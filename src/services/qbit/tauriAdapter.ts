import { fetch as tauriFetch } from '@tauri-apps/plugin-http'
import type { AxiosAdapter, AxiosHeaderValue, AxiosResponse, InternalAxiosRequestConfig } from 'axios'
import { AxiosError, AxiosHeaders } from 'axios'

/**
 * Axios adapter that issues qBittorrent Web API requests from Rust instead of
 * from the webview.
 *
 * This exists because qBittorrent cannot be called cross-origin at all, and
 * under Tauri the page origin (`http://tauri.localhost`) is by definition
 * foreign to `http://127.0.0.1:<port>`. Measured against the bundled 5.2.2:
 *
 *  - a request carrying any foreign `Origin` is rejected **401**, reads
 *    included — that is qBittorrent's CSRF check, not the browser's;
 *  - `OPTIONS` preflight returns **501 Not Implemented**;
 *  - the binary contains **zero** `Access-Control-*` strings, so no setting
 *    can make it emit `Access-Control-Allow-Origin`.
 *
 * Requests issued from Rust send no `Origin` header and are not subject to
 * browser CORS, which clears both problems at once. The session cookie
 * (`QBT_SID_<port>`) is held by the plugin's cookie jar — hence the `cookies`
 * feature on `tauri-plugin-http`.
 *
 * Deliberately a transport only: every qBittorrent call still originates in
 * VueTorrent's service layer. No torrent logic lives in Rust.
 */

/** Serialize axios `params` the way qBittorrent expects, dropping empty values. */
function buildUrl(config: InternalAxiosRequestConfig): string {
  const base = (config.baseURL ?? '').replace(/\/+$/, '')
  const path = (config.url ?? '').replace(/^\/+/, '')
  const url = base ? `${base}/${path}` : path

  const params = config.params as Record<string, unknown> | undefined
  if (!params) return url

  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    // qBittorrent treats an absent parameter and an empty one differently in
    // places (e.g. `category=` means "uncategorized"), so only null/undefined
    // are dropped — empty strings are forwarded verbatim.
    if (value === null || value === undefined) continue
    search.append(key, String(value))
  }

  const qs = search.toString()
  if (!qs) return url
  return url.includes('?') ? `${url}&${qs}` : `${url}?${qs}`
}

function buildBody(data: unknown): BodyInit | undefined {
  if (data === null || data === undefined) return undefined
  if (typeof data === 'string') return data
  if (data instanceof URLSearchParams) return data
  if (data instanceof FormData) return data
  if (data instanceof ArrayBuffer || ArrayBuffer.isView(data as ArrayBufferView)) return data as BodyInit
  return JSON.stringify(data)
}

async function readBody(response: Response, responseType: string | undefined): Promise<unknown> {
  switch (responseType) {
    case 'arraybuffer':
      return await response.arrayBuffer()
    case 'blob':
      return await response.blob()
    case 'text':
      return await response.text()
    default: {
      // qBittorrent answers 204 with an empty body on success for several
      // endpoints (auth/login among them), and plain text for others. Parsing
      // as JSON only when it actually is JSON keeps both shapes intact.
      const text = await response.text()
      if (text.length === 0) return ''
      try {
        return JSON.parse(text)
      } catch {
        return text
      }
    }
  }
}

export const tauriHttpAdapter: AxiosAdapter = async (config: InternalAxiosRequestConfig): Promise<AxiosResponse> => {
  const url = buildUrl(config)
  const method = (config.method ?? 'get').toUpperCase()

  const headers: Record<string, string> = {}
  const raw = typeof (config.headers as AxiosHeaders)?.toJSON === 'function' ? (config.headers as AxiosHeaders).toJSON() : (config.headers as Record<string, AxiosHeaderValue>)
  for (const [key, value] of Object.entries(raw ?? {})) {
    if (value === null || value === undefined) continue
    headers[key] = String(value)
  }
  // Let the runtime set the multipart boundary; a carried-over value corrupts
  // the upload.
  if (config.data instanceof FormData) delete headers['Content-Type']

  // Suppress the Origin header. tauri-plugin-http otherwise appends the
  // webview's own origin, which qBittorrent's CSRF check rejects with 401 and
  // logs as "Origin header & Target origin mismatch". An explicitly-empty
  // value is the plugin's documented signal to drop the header entirely, and
  // it only honours it when built with the `unsafe-headers` feature — see the
  // note beside the dependency in Cargo.toml.
  headers['Origin'] = ''

  let response: Response
  try {
    response = await tauriFetch(url, {
      method,
      headers,
      body: method === 'GET' || method === 'HEAD' ? undefined : buildBody(config.data)
    })
  } catch (cause) {
    throw new AxiosError(`qBittorrent request failed: ${(cause as Error)?.message ?? cause}`, AxiosError.ERR_NETWORK, config, undefined)
  }

  const data = await readBody(response, config.responseType)

  const responseHeaders = new AxiosHeaders()
  response.headers.forEach((value, key) => responseHeaders.set(key, value))

  const result: AxiosResponse = {
    data,
    status: response.status,
    statusText: response.statusText,
    headers: responseHeaders,
    config,
    request: null
  }

  // The adapter owns the validateStatus contract; axios does not re-apply it.
  const validate = config.validateStatus
  if (validate && !validate(response.status)) {
    throw new AxiosError(`Request failed with status code ${response.status}`, response.status >= 500 ? AxiosError.ERR_BAD_RESPONSE : AxiosError.ERR_BAD_REQUEST, config, null, result)
  }

  return result
}
