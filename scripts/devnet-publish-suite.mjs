// Devnet publish suite — exercises the real publish path end to end.
//
// It drives the RUNNING app through its own `autonomiService`, so
// `payment.ts` pays with the devnet manifest's key through the same
// external-signer code a phone wallet uses on mainnet. For each case it:
//   1. prepares and quotes the publish (the hybrid manifest of spec §4.1,
//      carrying the torrent's tracker-less metadata, §6.0 R1),
//   2. pays and stores (entries, then manifest, then beacons — all public
//      files, no raw chunks, §6.0 R0),
//   3. retrieves it by the manifest's address (`retrieve_publish`) and
//      compares every file, byte for byte, with the original, and the
//      metadata with the torrent's `info` dictionary (no trackers),
//   4. looks up every beacon from its infohash alone (`check_beacon`), and
//      a never-published infohash, which must not be found,
//   5. re-prepares the same torrent and requires nothing to be due
//      (every chunk, the manifest and the beacons already stored).
//
// Run (Windows, from the repo root):
//   .\scripts\devnet.ps1 start                     # 10 nodes: wave-batch only
//   .\scripts\devnet.ps1 start -Preset default     # 25 nodes: needed for Merkle
//   $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = '--remote-debugging-port=9222'
//   npx tauri dev                                  # wait for the window
//   node scripts/devnet-publish-suite.mjs small,folder,medium,mixed,large
//   node scripts/devnet-publish-suite.mjs merkle   # on the 25-node devnet
//   .\scripts\devnet.ps1 stop                      # ALWAYS: removes the manifest
//
// Cases (each is a "torrent": a name and a file list, as qBittorrent reports):
//   small  — one 100 KiB file (bundle only)
//   folder — two files, nested (bundle only)
//   medium — one 20 MiB file, past the ~12 MiB shrunk-data-map size (bundle)
//   mixed  — a 130 MiB file published on its own, plus small files including
//            a 2-byte one, which only works inside the bundle
//   large  — one 300 MiB file: 80 chunks, where Merkle would bill 128, so the
//            payment-mode rule must pay wave-batch
//   merkle — one 490 MB file: ~121 chunks, Merkle within tolerance, so Merkle
//            on a devnet with 16+ peers
//   multibatch — one 1.2 GB file: ~288 chunks, more than one 256-leaf Merkle
//            batch, so two payForMerkleTree calls (25-node devnet; slow)
//   hybrid — one 100 KiB file in a hybrid (v1 + v2) torrent: both beacons
//            must be quoted, then stored (nothing due on re-prepare)
// Test data is random, generated once into %TEMP%\anttorrent-devnet-suite and
// reused across runs. Each run builds a fresh .torrent (random piece hashes,
// so a new infohash), so a re-run of stored content pays only for new
// beacons, a new bundle and a new manifest.
//
// Devnet only. Never point this at mainnet: it pays without asking.
import { chromium } from 'playwright-core'
import { createHash, randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const DEVTOOLS = process.env.DEVTOOLS_URL ?? 'http://127.0.0.1:9222'
const ROOT = join(tmpdir(), 'anttorrent-devnet-suite')
const DATA = join(ROOT, 'data')
const OUT = join(ROOT, 'out')
const MiB = 1024 * 1024

// Each case is a torrent: its name and its files (paths relative to DATA, the
// "save path"), exactly the shape qBittorrent's file list has.
const CASES = {
  small: { name: 'small.bin', files: { 'small.bin': 100 * 1024 } },
  folder: { name: 'folder', files: { 'folder/a.bin': 30_000, 'folder/sub/b.bin': 50_000 } },
  medium: { name: 'medium.bin', files: { 'medium.bin': 20 * MiB } },
  mixed: {
    name: 'mixed',
    files: { 'mixed/big.bin': 130 * MiB, 'mixed/cover.jpg': 50_000, 'mixed/notes/readme.txt': 3000, 'mixed/tiny.txt': 2 }
  },
  large: { name: 'large.bin', files: { 'large.bin': 300 * MiB } },
  merkle: { name: 'merkle.bin', files: { 'merkle.bin': 490_000_000 } },
  multibatch: { name: 'multibatch.bin', files: { 'multibatch.bin': 1_200_000_000 } },
  hybrid: { name: 'hybrid.bin', files: { 'hybrid.bin': 100 * 1024 }, hybrid: true }
}

const wanted = (process.argv[2] ?? 'small,folder,medium').split(',')
for (const name of wanted) if (!CASES[name]) throw new Error(`unknown case '${name}' (use: ${Object.keys(CASES).join(', ')})`)

const sha = p => createHash('sha256').update(readFileSync(p)).digest('hex')

// A minimal .torrent for a case: an announce URL holding a fake passkey (which
// must never be stored), and an info dictionary with random piece hashes, so
// every run has a new infohash. Rust checks only that `info` hashes to the
// infohash, so the pieces need not match the data.
const bstr = b => Buffer.concat([Buffer.from(`${b.length}:`), Buffer.from(b)])
function makeTorrent(c) {
  const total = Object.values(c.files).reduce((a, b) => a + b, 0)
  const info = Buffer.concat([Buffer.from(`d6:lengthi${total}e4:name`), bstr(c.name), Buffer.from('12:piece lengthi4194304e6:pieces'), bstr(randomBytes(20)), Buffer.from('e')])
  const torrent = Buffer.concat([Buffer.from('d8:announce'), bstr('http://tracker.invalid/passkey-123/announce'), Buffer.from('4:info'), info, Buffer.from('e')])
  return {
    torrent,
    expectedMetadata: Buffer.concat([Buffer.from('d4:info'), info, Buffer.from('e')]),
    v1: createHash('sha1').update(info).digest('hex'),
    v2: c.hybrid ? createHash('sha256').update(info).digest('hex') : ''
  }
}

// Where a torrent file lands after retrieval: under its path with the
// torrent's root folder stripped (publish_layout.rs). Test names need no
// sanitising, so that is the whole mapping.
const entryPath = (c, rel) => (rel.startsWith(`${c.name}/`) ? rel.slice(c.name.length + 1) : rel)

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
  const c = CASES[name]
  const made = makeTorrent(c)
  const torrent = { name: c.name, savePath: DATA, infohash_v1: made.v1, infohash_v2: made.v2 }
  const exported = made.torrent.toString('base64')
  const files = Object.entries(c.files).map(([rel, size], index) => ({ index, name: rel, size, progress: 1 }))
  console.log(`\n== ${name}: ${files.length} file(s)`)
  const started = Date.now()

  const r = await page.evaluate(
    async ([t, f, e]) => {
      const s = await import('/src/autonomi/autonomiService.ts')
      const blob = new Blob([Uint8Array.from(atob(e), ch => ch.charCodeAt(0))])
      const q = await s.preparePublish(t, f, blob)
      const prepared = {
        mode: q.raw.payment_mode,
        chunks: q.raw.total_chunks,
        already: q.raw.already_stored,
        cost: q.costAnt,
        upper: q.costIsUpperBound,
        payments: q.payments,
        address: q.address,
        metadataBytes: q.raw.metadata_bytes,
        beacons: q.raw.beacon_addresses.length,
        waveBudget: `${q.raw.wave_budget_used}/${q.raw.wave_budget_chunks}`,
        entries: q.raw.entries.map(e => `${e.path} [${e.kind}, ${e.files} file(s), ${e.chunks} chunks, ${e.payment_mode}]`)
      }
      // A stalled publish (paid, not fully stored) is finished against the
      // same payment — the path the app's "finish publishing" button takes.
      // Force one with ANTTORRENT_FAULT_STALL_ONCE=1 on a debug build.
      let stalled = null
      let outcome
      try {
        outcome = await s.completePublish(q)
      } catch (error) {
        if (!(error instanceof s.PublishStalledError)) throw error
        stalled = error.message
        outcome = await s.resumePublish(error.publishId, error.costAnt)
      }
      return { prepared, outcome, stalled }
    },
    [torrent, files, exported]
  )
  const seconds = Math.round((Date.now() - started) / 1000)
  const { entries, ...summary } = r.prepared
  console.log('  prepared:', JSON.stringify(summary))
  for (const e of entries) console.log('    entry', e)
  if (r.stalled) console.log(`  stalled, then resumed without paying again: ${r.stalled}`)
  console.log(`  paid: ${r.outcome.costAnt.toFixed(4)} test ANT; ${seconds} s`)
  if (r.outcome.address !== r.prepared.address) throw new Error('address changed between prepare and store')

  // Round trip: retrieve by the manifest's address, compare every file.
  const dest = join(OUT, name)
  rmSync(dest, { recursive: true, force: true })
  const got = await invoke('retrieve_publish', { address: r.outcome.address, destDir: dest })
  const mismatched = Object.keys(c.files).filter(rel => {
    try {
      return sha(join(dest, entryPath(c, rel))) !== sha(join(DATA, rel))
    } catch {
      return true
    }
  })
  const metadataOk = got.metadata === made.expectedMetadata.toString('base64') && !existsSync(join(dest, '.anttorrent'))
  const roundTrip = got.failed.length === 0 && mismatched.length === 0 && metadataOk
  const { metadata: _m, ...gotSummary } = got
  console.log(
    '  retrieved:',
    JSON.stringify(gotSummary),
    mismatched.length ? `MISMATCHED: ${mismatched.join(', ')}` : '',
    '-> byte-identical:',
    roundTrip,
    '; metadata tracker-less and kept out of the files:',
    metadataOk
  )

  // Beacons: found from the infohash alone; a never-published one is not.
  const lookups = await Promise.all([made.v1, made.v2, randomBytes(20).toString('hex')].filter(Boolean).map(h => invoke('check_beacon', { infohash: h })))
  const beaconsOk = lookups.slice(0, -1).every(x => x === 'available') && lookups.at(-1) === 'not_pinned'
  console.log('  check_beacon:', JSON.stringify(lookups), '-> as expected:', beaconsOk)

  // Re-prepare: entries, manifest and beacon must all already be stored.
  const again = await page.evaluate(
    async ([t, f, e]) => {
      const s = await import('/src/autonomi/autonomiService.ts')
      const blob = new Blob([Uint8Array.from(atob(e), ch => ch.charCodeAt(0))])
      const q = await s.preparePublish(t, f, blob)
      const due = {
        address: q.address,
        wave: q.raw.wave_payments.length,
        merkleBatches: q.raw.merkle_batches.length,
        already: q.raw.already_stored,
        total: q.raw.total_chunks
      }
      await s.cancelPublish(q)
      return due
    },
    [torrent, files, exported]
  )
  const nothingDue = again.address === r.outcome.address && again.wave === 0 && again.merkleBatches === 0
  console.log('  re-prepare:', JSON.stringify(again), '-> nothing due:', nothingDue)

  results.push({
    name,
    mode: r.prepared.mode,
    beacons: r.prepared.beacons,
    resumed: Boolean(r.stalled),
    entries: entries.length,
    chunks: r.prepared.chunks,
    quoted: r.prepared.cost,
    upperBound: r.prepared.upper,
    paid: r.outcome.costAnt,
    roundTrip,
    beaconsOk,
    nothingDue,
    seconds
  })
}

console.log('\nSUMMARY')
console.table(results)
await browser.close()
process.exit(results.every(r => r.roundTrip && r.beaconsOk && r.nothingDue) ? 0 : 1)
