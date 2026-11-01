// Devnet publish suite — exercises the real publish path end to end.
//
// It drives the RUNNING app through its own `autonomiService`, so
// `payment.ts` pays with the devnet manifest's key through the same
// external-signer code a phone wallet uses on mainnet. For each case it:
//   1. prepares and quotes the publish,
//   2. pays and stores (content, then beacon),
//   3. downloads by the public address and compares bytes with the original,
//   4. re-prepares the same content and requires nothing to be due
//      (every chunk and the beacon already stored).
//
// Run (Windows, from the repo root):
//   .\scripts\devnet.ps1 start                     # 10 nodes: wave-batch only
//   .\scripts\devnet.ps1 start -Preset default     # 25 nodes: needed for Merkle
//   $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = '--remote-debugging-port=9222'
//   npx tauri dev                                  # wait for the window
//   node scripts/devnet-publish-suite.mjs small,folder,medium,large
//   .\scripts\devnet.ps1 stop                      # ALWAYS: removes the manifest
//
// Cases: small (100 KiB), folder (2 files, nested), medium (20 MiB, past the
// ~12 MiB shrunk-data-map size), large (300 MiB, 80 chunks — wave-batch on 10
// nodes, Merkle on 25). Test data is random, generated once into
// %TEMP%\anttorrent-devnet-suite and reused across runs. Each run uses a fresh
// random infohash, so a re-run of stored content pays only for a new beacon.
//
// Devnet only. Never point this at mainnet: it pays without asking.
import { chromium } from 'playwright-core'
import { createHash, randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'

const DEVTOOLS = process.env.DEVTOOLS_URL ?? 'http://127.0.0.1:9222'
const ROOT = join(tmpdir(), 'anttorrent-devnet-suite')
const DATA = join(ROOT, 'data')
const OUT = join(ROOT, 'out')
const MiB = 1024 * 1024

const CASES = {
  small: { path: join(DATA, 'small.bin'), files: { 'small.bin': 100 * 1024 } },
  folder: { path: join(DATA, 'folder'), files: { 'folder/a.bin': 30_000, 'folder/sub/b.bin': 50_000 } },
  medium: { path: join(DATA, 'medium.bin'), files: { 'medium.bin': 20 * MiB } },
  large: { path: join(DATA, 'large.bin'), files: { 'large.bin': 300 * MiB } }
}

const wanted = (process.argv[2] ?? 'small,folder,medium').split(',')
for (const name of wanted) if (!CASES[name]) throw new Error(`unknown case '${name}' (use: ${Object.keys(CASES).join(', ')})`)

const sha = p => createHash('sha256').update(readFileSync(p)).digest('hex')
// Windows ships bsdtar as System32\tar.exe; Git Bash's GNU tar reads `C:` as a remote host.
const TAR = process.platform === 'win32' ? join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : 'tar'

// Generate any missing test data.
mkdirSync(OUT, { recursive: true })
for (const name of wanted) {
  for (const [rel, size] of Object.entries(CASES[name].files)) {
    const p = join(DATA, rel)
    if (existsSync(p)) continue
    mkdirSync(join(p, '..'), { recursive: true })
    writeFileSync(p, randomBytes(size))
  }
}

const browser = await chromium.connectOverCDP(DEVTOOLS)
const page = browser
  .contexts()
  .flatMap(c => c.pages())
  .find(p => p.url().includes('localhost:3000'))
if (!page) throw new Error(`AntTorrent page not found at ${DEVTOOLS} — is 'tauri dev' running with the DevTools port open?`)
page.on('console', m => {
  if (m.type() === 'error') console.log('  [page error]', m.text().slice(0, 300))
})

const invoke = (cmd, args) => page.evaluate(([c, a]) => window.__TAURI_INTERNALS__.invoke(c, a), [cmd, args])

// Let the page settle before paying for anything. After an `npm install`,
// Vite re-optimises dependencies on first load and reloads the page, which
// destroys any evaluate in flight. Import the service once up front (that is
// what triggers the re-optimisation) and wait until a few seconds pass with
// no navigation.
let navigations = 0
page.on('framenavigated', f => {
  if (f === page.mainFrame()) navigations++
})
for (let attempt = 1; ; attempt++) {
  const before = navigations
  try {
    await page.waitForLoadState('networkidle', { timeout: 120_000 })
    await page.evaluate(() => import('/src/autonomi/autonomiService.ts'))
    await page.waitForTimeout(5000)
    if (navigations === before) break
  } catch (error) {
    if (!/context was destroyed|navigation/i.test(String(error))) throw error
  }
  if (attempt === 10) throw new Error('page kept reloading; is Vite still optimising dependencies?')
}

// Refuse to run against mainnet.
const manifest = await invoke('load_devnet_manifest').catch(() => null)
if (!manifest) throw new Error('no devnet manifest loaded — start the devnet first (this script pays without asking)')

// Wait until the embedded client is connected.
for (let i = 0; ; i++) {
  const status = JSON.stringify(await invoke('get_connection_status').catch(e => ({ error: String(e) })))
  if (/"connected"/.test(status)) {
    console.log('client:', status)
    break
  }
  if (i > 60) throw new Error('client never connected: ' + status)
  await new Promise(r => setTimeout(r, 5000))
}

const results = []
for (const name of wanted) {
  const path = CASES[name].path
  const torrent = { content_path: path, infohash_v1: randomBytes(20).toString('hex'), infohash_v2: '' }
  console.log(`\n== ${name}: ${path}`)
  const started = Date.now()

  const r = await page.evaluate(async t => {
    const s = await import('/src/autonomi/autonomiService.ts')
    const q = await s.preparePublish(t)
    const prepared = {
      mode: q.raw.payment_mode,
      chunks: q.raw.total_chunks,
      already: q.raw.already_stored,
      cost: q.costAnt,
      upper: q.costIsUpperBound,
      payments: q.payments,
      address: q.address,
      beacon: q.raw.beacon_address
    }
    const outcome = await s.completePublish(q)
    return { prepared, outcome }
  }, torrent)
  const seconds = Math.round((Date.now() - started) / 1000)
  console.log('  prepared:', JSON.stringify(r.prepared))
  console.log(`  paid: ${r.outcome.costAnt.toFixed(4)} test ANT; ${seconds} s`)
  if (r.outcome.address !== r.prepared.address) throw new Error('address changed between prepare and store')

  // Round trip: download by the public address and compare with the original.
  const dest = join(OUT, `${name}.download`)
  await invoke('download_public', { transferId: `suite-${name}-${Date.now()}`, address: r.outcome.address, destPath: dest })
  let roundTrip
  if (name === 'folder') {
    const x = join(OUT, 'folder-x')
    rmSync(x, { recursive: true, force: true })
    mkdirSync(x, { recursive: true })
    execFileSync(TAR, ['-xf', dest, '-C', x])
    roundTrip = Object.keys(CASES.folder.files).every(rel => sha(join(x, rel)) === sha(join(DATA, rel)))
  } else {
    roundTrip = sha(dest) === sha(path)
  }
  console.log('  round trip byte-identical:', roundTrip)

  // Re-prepare: content and beacon must both already be stored.
  const again = await page.evaluate(async t => {
    const s = await import('/src/autonomi/autonomiService.ts')
    const q = await s.preparePublish(t)
    const due = {
      address: q.address,
      content: q.raw.content_payments.length,
      merkleBatches: q.raw.merkle_batches.length,
      beacon: q.raw.beacon_payments.length,
      already: q.raw.already_stored,
      total: q.raw.total_chunks
    }
    await s.cancelPublish(q)
    return due
  }, torrent)
  const nothingDue = again.address === r.outcome.address && again.content === 0 && again.merkleBatches === 0 && again.beacon === 0
  console.log('  re-prepare:', JSON.stringify(again), '-> nothing due:', nothingDue)

  results.push({
    name,
    mode: r.prepared.mode,
    chunks: r.prepared.chunks,
    quoted: r.prepared.cost,
    upperBound: r.prepared.upper,
    paid: r.outcome.costAnt,
    roundTrip,
    nothingDue,
    seconds
  })
}

console.log('\nSUMMARY')
console.table(results)
await browser.close()
process.exit(results.every(r => r.roundTrip && r.nothingDue) ? 0 : 1)
