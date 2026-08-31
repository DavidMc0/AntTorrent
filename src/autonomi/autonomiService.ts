/**
 * Autonomi operations, as consumed by the frontend.
 *
 * **Phase 4: every function here is a stub returning mock data.** Nothing in
 * this file touches the network, a wallet, or real ANT. Phase 6 replaces each
 * body with an `invoke()` call into `autonomi_ops.rs` while keeping these
 * signatures, so the store and the Phase 5 UI can be built and exercised
 * against stubs first.
 *
 * It lives in `src/autonomi/` rather than `src/services/` deliberately:
 * `src/autonomi/` is the Tauri-bridge boundary, and that is what these
 * functions become. `src/services/` stays qBittorrent territory.
 */

/** Milliseconds the `uploadPath` stub takes before resolving. */
const STUB_UPLOAD_DELAY_MS = 2000

/** Milliseconds the `getQuote` stub takes before resolving. */
const STUB_QUOTE_DELAY_MS = 500

/** ANT cost every `getQuote` stub call reports, per the Phase 4 brief. */
const STUB_QUOTE_ANT = 0.05

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

/**
 * A syntactically plausible Autonomi address: 64 lowercase hex characters,
 * matching the 32-byte XOR name a real upload returns. Random rather than
 * derived from the path — a real address cannot be computed from content
 * without running self-encryption, so deriving one here would teach the UI a
 * relationship that does not exist.
 */
function fakeAddress(): string {
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
}

/**
 * Upload a local path to Autonomi and return its content address.
 *
 * Phase 6: `dir_upload_public` / `file_upload` through `autonomi_ops.rs`,
 * paid via the external-signer flow.
 *
 * @param path absolute path to the torrent's content on disk
 */
export async function uploadPath(path: string): Promise<string> {
  console.debug(`[autonomiService stub] uploadPath(${path})`)
  await delay(STUB_UPLOAD_DELAY_MS)
  return fakeAddress()
}

/**
 * Estimate the cost in ANT of uploading a local path.
 *
 * Phase 6: a live quote. Storage pricing is dynamic, so the real
 * implementation must always fetch rather than assume — no caller should
 * ever treat a quote as a fixed price.
 *
 * @param path absolute path to the torrent's content on disk
 */
export async function getQuote(path: string): Promise<number> {
  console.debug(`[autonomiService stub] getQuote(${path})`)
  await delay(STUB_QUOTE_DELAY_MS)
  return STUB_QUOTE_ANT
}
