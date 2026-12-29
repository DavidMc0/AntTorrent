/**
 * Captures the browser demo's main screens in light and dark, at 1280x800 and
 * 800x600. Two runs on the same machine produce byte-identical PNGs.
 *
 *   npm run build-demo
 *   npx playwright-core install chromium      # once
 *   npm run screenshots -- [--out <dir>] [--only <text in the file name>] [--axe <file.json>]
 *
 * `--axe` also checks every screen with axe (WCAG 2 A and AA), prints a summary
 * and writes the details to that file. It only reports: it never fails the run.
 *
 * The output folder also gets a README.md gallery, which GitHub renders.
 *
 * What makes it repeatable: the demo's data is fixed (`src/demo/`), the page's
 * clock is stopped and only moves when this script moves it, animations are
 * off, and every request that leaves this machine is blocked.
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const { values: args } = parseArgs({
  options: {
    out: { type: 'string', default: 'screenshots' },
    only: { type: 'string', default: '' },
    axe: { type: 'string', default: '' }
  }
})

const { now, hashes } = JSON.parse(await readFile(new URL('../src/demo/fixed.json', import.meta.url), 'utf8'))
const NOW = Date.parse(now)

/** Long enough for the demo to settle: 15 polls, 2 s apart, the first at once. */
const WARM_UP_MS = 29_000

const WORKERS = 4

const THEMES = ['light', 'dark']
const SIZES = [
  { width: 1280, height: 800 },
  { width: 800, height: 600 }
]

// ── Views ──

/** Without a `displayMode`, what a new profile shows. `viewDefaults` stops the app replacing a saved mode with its default. */
const dashboard = displayMode => ({
  route: '/',
  ready: 'text=Sintel (2010) 4K',
  storage: displayMode && { vuetorrent_dashboard: { displayMode, viewDefaults: 1 } }
})
const detail = (torrent, tab, ready) => ({ route: `/torrent/${hashes[torrent]}/${tab}`, ready })

/** Opens Ubuntu's Publish dialog: finished, and not published yet. */
async function openPublishDialog(page) {
  await page.locator('.v-window-item--active').getByRole('button', { name: 'Publish a permanent copy' }).click()
  await page.locator('.v-dialog').getByText('Before you publish').waitFor()
  // Until its opening transition ends, the dialog's backdrop takes the clicks.
  await page.clock.runFor(500)
}

async function connectWallet(page) {
  await page.locator('.v-dialog').getByRole('button', { name: 'Connect Wallet' }).click()
  // The demo's quote takes 500 ms, and the clock is stopped, so it stays here.
  await page.locator('.v-dialog').getByText('Preparing and estimating cost').waitFor()
}

/** `route` is loaded, `ready` must appear, then `act` sets the screen up. */
const VIEWS = {
  'dashboard-table': dashboard(),
  'dashboard-table-sorted': {
    ...dashboard(),
    act: async page => {
      const header = page.getByRole('button', { name: 'Size' })
      await header.click()
      await page.clock.runFor(1_000)
      await header.click()
      await page.locator('th[aria-sort="descending"]').waitFor()
      await page.clock.runFor(1_000)
    }
  },
  'dashboard-list': dashboard('list'),
  'dashboard-list-full': { ...dashboard('list'), fullHeight: true },
  'dashboard-grid': dashboard('grid'),
  'dashboard-no-matches': {
    ...dashboard(),
    act: async page => {
      await page.locator('#searchInput').fill('no such torrent')
      await page.clock.runFor(1_000)
      await page.getByText('No torrents match').waitFor()
    }
  },
  'add-dialog': {
    ...dashboard(),
    act: async page => {
      await page.locator('.v-app-bar .mdi-plus').click()
      await page.locator('.v-dialog').getByText('Sequential').first().waitFor()
    }
  },
  'settings-general': { route: '/settings/vuetorrent/general', ready: 'text=Current version' },
  'settings-downloads': { route: '/settings/downloads', ready: '.v-window-item--active .v-list-subheader' },
  'detail-overview': detail('debian', 'overview', 'text=Copy hash'),
  'detail-info': detail('debian', 'info', '.v-window-item--active .v-expansion-panel'),
  'detail-trackers': detail('debian', 'trackers', 'text=bttracker.debian.org'),
  'detail-peers': detail('debian', 'peers', 'text=Transmission 4.0.6'),
  'detail-content': {
    ...detail('sintel', 'content', '.v-window-item--active .mdi-folder'),
    act: async page => {
      await page.locator('.v-window-item--active .mdi-folder').click()
      // The list only draws its new rows on the next frame.
      await page.clock.runFor(100)
      await page.getByText('poster.jpg').waitFor()
    }
  },
  'detail-autonomi-not-published': detail('ubuntu', 'autonomi', 'text=Not published'),
  'detail-autonomi-publishing': detail('bigBuckBunny', 'autonomi', 'text=Publishing…'),
  'detail-autonomi-published': detail('sintel', 'autonomi', 'text=Permanent address'),
  'detail-autonomi-stalled': detail('tearsOfSteel', 'autonomi', 'text=Finish publishing'),
  'detail-autonomi-interrupted': detail('cosmosLaundromat', 'autonomi', 'text=Retry'),
  'publish-no-wallet': { ...detail('ubuntu', 'autonomi', 'text=Not published'), act: openPublishDialog },
  'publish-preparing': {
    ...detail('ubuntu', 'autonomi', 'text=Not published'),
    act: async page => {
      await openPublishDialog(page)
      await connectWallet(page)
    },
    // Less than the quote takes.
    settle: 200
  },
  'publish-ready': {
    ...detail('ubuntu', 'autonomi', 'text=Not published'),
    act: async page => {
      await openPublishDialog(page)
      await connectWallet(page)
      await page.clock.runFor(1_000)
      const dialog = page.locator('.v-dialog')
      await dialog.getByText('0.05 ANT').waitFor()
      await dialog.getByRole('checkbox').check()
      await dialog.getByPlaceholder('PUBLISH').fill('PUBLISH')
    }
  }
}

// ── Capture ──

const NO_MOTION = '*, *::before, *::after { transition: none !important; animation: none !important; caret-color: transparent !important; scroll-behavior: auto !important; }'

/** Text and icons finish loading, and drawing settles, in real time rather than the page's. */
async function stableScreenshot(page) {
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  let previous
  for (let attempt = 0; attempt < 10; attempt++) {
    const png = await page.screenshot({ animations: 'disabled', scale: 'css' })
    if (previous?.equals(png)) return png
    previous = png
    await new Promise(done => setTimeout(done, 100))
  }
  throw new Error('the page never stopped changing')
}

const AXE = createRequire(import.meta.url).resolve('axe-core/axe.min.js')

/** Runs after the screenshot, so it can't change one. */
async function checkAccessibility(page) {
  await page.addScriptTag({ path: AXE })
  await page.evaluate(() => {
    window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'], resultTypes: ['violations'] }).then(({ violations }) => (window.axeViolations = violations))
  })
  // axe waits on timers, and the page's clock only moves when told to.
  for (let attempt = 0; attempt < 600; attempt++) {
    const violations = await page.evaluate(() => window.axeViolations)
    if (violations) {
      return violations.map(({ id, impact, help, nodes }) => ({
        id,
        impact,
        help,
        nodes: nodes.map(({ target, html, any }) => ({ target: target.join(' '), html: html.slice(0, 200), why: any[0]?.message }))
      }))
    }
    await page.clock.runFor(20)
  }
  throw new Error('axe never finished')
}

/** One line per rule: how bad, how many elements, on how many screens. */
function axeSummary(report) {
  const rules = new Map()
  for (const { id, impact, help, nodes } of Object.values(report).flat()) {
    const rule = rules.get(id) ?? { impact, help, elements: 0, screens: 0 }
    rule.elements += nodes.length
    rule.screens++
    rules.set(id, rule)
  }
  const lines = [...rules].map(([id, { impact, help, elements, screens }]) => `  ${impact}: ${id} (${help}), ${elements} elements on ${screens} screens`)
  return [`axe: ${rules.size} rules broken over ${Object.keys(report).length} screens`, ...lines.sort()].join('\n')
}

async function capture(browser, base, theme, viewport, view) {
  const context = await browser.newContext({
    viewport,
    colorScheme: theme,
    reducedMotion: 'reduce',
    locale: 'en-US',
    timezoneId: 'UTC',
    serviceWorkers: 'block'
  })
  try {
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(error))
    await page.route(
      url => url.origin !== base,
      route => route.abort()
    )

    await page.addInitScript(storage => {
      for (const [key, value] of Object.entries(storage)) localStorage.setItem(key, JSON.stringify(value))
    }, view.storage ?? {})
    await page.clock.install({ time: NOW - WARM_UP_MS - 1_000 })
    await page.clock.pauseAt(NOW - WARM_UP_MS)

    await page.goto(`${base}/#${view.route}`)
    await page.addStyleTag({ content: NO_MOTION })
    await page.locator(view.ready).first().waitFor()
    if (!(await page.locator(`.v-application.v-theme--${theme}-legacy`).count())) throw new Error(`the ${theme} theme is not active`)

    await page.clock.runFor(WARM_UP_MS)
    await view.act?.(page)
    if (view.fullHeight) {
      // A taller window, not Playwright's `fullPage`, which leaves the fixed bars mid-page.
      const height = await page.evaluate(() => document.documentElement.scrollHeight)
      await page.setViewportSize({ width: viewport.width, height })
    }
    await page.clock.runFor(view.settle ?? 500)
    // Nothing should look hovered because of where the last click happened to be.
    await page.mouse.move(0, 0)

    const png = await stableScreenshot(page)
    if (errors.length) throw new Error(`page error: ${errors[0].stack ?? errors[0]}`)
    return { png, violations: args.axe ? await checkAccessibility(page) : [] }
  } finally {
    await context.close()
  }
}

function gallery(files) {
  const lines = ['# Screenshots', '', 'Generated by `scripts/screenshots.mjs` from the browser demo, with made-up data. Do not edit by hand.', '']
  for (const name of Object.keys(VIEWS)) {
    const shots = files.filter(file => file.name === name)
    if (!shots.length) continue
    lines.push(`## ${name}`, '')
    for (const { theme, size, file } of shots) lines.push(`${theme}, ${size}`, '', `![${name}, ${theme}, ${size}](${file})`, '')
  }
  return lines.join('\n')
}

const out = resolve(args.out)
const server = await preview({ mode: 'demo', logLevel: 'warn', preview: { host: '127.0.0.1', port: 4173, strictPort: false } })
const base = new URL(server.resolvedUrls.local[0]).origin
const browser = await chromium.launch()

try {
  // Only this script's own files, so a view that was renamed doesn't linger.
  if (!args.only) for (const theme of THEMES) await rm(join(out, theme), { recursive: true, force: true })

  const files = THEMES.flatMap(theme =>
    SIZES.flatMap(viewport => {
      const size = `${viewport.width}x${viewport.height}`
      return Object.keys(VIEWS).map(name => ({ name, theme, viewport, size, file: `${theme}/${size}/${name}.png` }))
    })
  ).filter(({ file }) => file.includes(args.only))
  if (!files.length) throw new Error(`nothing matches --only ${args.only}`)

  // Each capture has its own browser context, so several can run side by side.
  const queue = [...files]
  const report = {}
  async function work() {
    for (let shot = queue.shift(); shot; shot = queue.shift()) {
      const { name, theme, viewport, file } = shot
      try {
        const { png, violations } = await capture(browser, base, theme, viewport, VIEWS[name])
        await mkdir(dirname(join(out, file)), { recursive: true })
        await writeFile(join(out, file), png)
        report[file] = violations
      } catch (error) {
        queue.length = 0
        throw new Error(`${file}: ${error.message}`, { cause: error })
      }
      console.log(file)
    }
  }
  await Promise.all(Array.from({ length: WORKERS }, work))

  if (args.axe) {
    const sorted = Object.fromEntries(files.map(({ file }) => [file, report[file]]))
    await mkdir(dirname(resolve(args.axe)), { recursive: true })
    await writeFile(resolve(args.axe), JSON.stringify(sorted, null, 2))
    console.log(axeSummary(sorted))
  }

  if (!args.only) await writeFile(join(out, 'README.md'), gallery(files))
} finally {
  await browser.close()
  await server.close()
}
