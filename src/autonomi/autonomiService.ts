/**
 * Autonomi operations, as consumed by the frontend.
 *
 * **Phases 4–5: every function here is a stub returning mock data.** Nothing in
 * this file touches the network, a wallet, or real ANT. Phase 6 replaces each
 * body with an `invoke()` call into `autonomi_ops.rs` while keeping these
 * signatures, so the store and the Phase 5 UI can be built and exercised
 * against stubs first.
 *
 * It lives in `src/autonomi/` rather than `src/services/` deliberately:
 * `src/autonomi/` is the Tauri-bridge boundary, and that is what these
 * functions become. `src/services/` stays qBittorrent territory.
 *
 * **AntTorrent only publishes; it has no private upload** (owner decision,
 * 2026-09-27). Storing a torrent on Autonomi exists so *other people* can
 * fetch it when the swarm dies, which a private upload cannot do. Do not add
 * a private variant or a `public` flag without revisiting that decision — see
 * §3.5 of the spec.
 */

/** Milliseconds the `publishPath` stub takes before resolving. */
const STUB_PUBLISH_DELAY_MS = 2000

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
 * Publish a local path to Autonomi and return its content address.
 *
 * Public means the root data map is stored as a plaintext chunk: anyone can
 * fetch the content by address, and node operators can discover it by
 * trawling chunks. There is no takedown. Callers must only reach this through
 * the Publish dialog's per-item attestation.
 *
 * Phase 6: `dir_upload_public` / `file_upload` with public access through
 * `autonomi_ops.rs`, paid via the external-signer flow.
 *
 * @param path absolute path to the torrent's content on disk
 */
export async function publishPath(path: string): Promise<string> {
  console.debug(`[autonomiService stub] publishPath(${path})`)
  await delay(STUB_PUBLISH_DELAY_MS)
  return fakeAddress()
}

/**
 * Estimate the cost in ANT of publishing a local path.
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
