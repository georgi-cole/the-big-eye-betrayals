import { createServer } from 'node:http'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { openBetrayalsLedger } from './betrayalsLedger.mjs'
import {
  checkBetrayalsGeminiKey,
  generateBetrayalsDialogue,
} from '../../supabase/functions/betrayals-live/dialogue.mjs'
import {
  maxRequestBytes,
  parseBetrayalsDialogueRequest,
  parseBetrayalsUsageQuery,
} from '../../supabase/functions/betrayals-live/protocol.mjs'

export { parseBetrayalsDialogueRequest }

const defaultPort = 8782
const api = '/api/betrayals-live'
const loopbackHosts = new Set(['localhost', '127.0.0.1', '[::1]'])

function validKey(value) {
  return typeof value === 'string' && /^[\x21-\x7e]{16,512}$/.test(value)
}

function allowedLocalRequest(request) {
  const { host, origin, 'sec-fetch-site': fetchSite } = request.headers
  if (!host || (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none')) return false
  try {
    const local = new URL(`http://${host}`)
    return (
      loopbackHosts.has(local.hostname) &&
      local.host === host.toLowerCase() &&
      (!origin || origin === local.origin)
    )
  } catch {
    return false
  }
}

async function readJson(request) {
  if (request.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    request.resume()
    return null
  }
  if (Number(request.headers['content-length']) > maxRequestBytes) {
    request.resume()
    return null
  }
  const chunks = []
  let bytes = 0
  for await (const chunk of request) {
    bytes += chunk.length
    if (bytes <= maxRequestBytes) chunks.push(chunk)
  }
  if (bytes > maxRequestBytes) return null
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)))
}

function respond(response, status, data) {
  response.writeHead(status, {
    'cache-control': 'no-store',
    'content-type': 'application/json; charset=utf-8',
    'x-content-type-options': 'nosniff',
  })
  response.end(JSON.stringify(data))
}

const errors = {
  invalid: 400,
  busy: 409,
  limit: 429,
  unavailable: 503,
  'key-rejected': 422,
  'provider-unreachable': 502,
}

function failure(response, error) {
  respond(response, errors[error], { error })
}

function ledgerPath() {
  const localState =
    process.env.LOCALAPPDATA || process.env.XDG_STATE_HOME || join(homedir(), '.local', 'state')
  return process.env.BETRAYALS_LIVE_LEDGER || join(localState, 'BetrayalsLive', 'requests.jsonl')
}

export function createBetrayalsLiveServer({
  apiKey = process.env.BETRAYALS_GEMINI_API_KEY?.trim(),
  file = ledgerPath(),
  limits,
  now = Date.now,
  fetchProvider = fetch,
  timeout = 12_000,
} = {}) {
  let ledger
  try {
    ledger = openBetrayalsLedger(file, limits)
  } catch {
    // Failing closed keeps a damaged or unavailable ledger from restoring spent credits.
  }
  let activeKey = validKey(apiKey) ? apiKey : undefined
  let inFlight
  let connecting = false

  function status() {
    if (!ledger) return { available: false, reason: 'ledger-unavailable' }
    if (!activeKey) return { available: false, reason: 'key-required' }
    return { available: true }
  }

  async function connect(request, response) {
    let candidate
    try {
      const input = await readJson(request)
      candidate = typeof input?.key === 'string' ? input.key.trim() : undefined
    } catch {
      return failure(response, 'invalid')
    }
    if (!validKey(candidate)) return failure(response, 'invalid')
    if (!ledger) return failure(response, 'unavailable')
    if (connecting || inFlight) return failure(response, 'busy')
    connecting = true
    try {
      const result = await checkBetrayalsGeminiKey(candidate, fetchProvider)
      if (result !== 'connected') return failure(response, result)
      // A key submitted through the playtest belongs to this gateway process only.
      activeKey = candidate
      respond(response, 200, status())
    } finally {
      connecting = false
    }
  }

  async function chat(request, response) {
    let input
    try {
      input = parseBetrayalsDialogueRequest(await readJson(request))
    } catch {
      return failure(response, 'invalid')
    }
    if (!input) return failure(response, 'invalid')
    if (!ledger || !activeKey) return failure(response, 'unavailable')
    if (connecting) return failure(response, 'busy')
    const admission = ledger.admit(input, now())
    switch (admission.kind) {
      case 'existing':
        if (admission.lines)
          return respond(response, 200, {
            lines: admission.lines,
            relationship: admission.relationship,
            tableReaction: admission.tableReaction,
          })
        return failure(response, inFlight === admission.key ? 'busy' : 'unavailable')
      case 'invalid':
        return failure(response, 'invalid')
      case 'limit':
        return respond(response, 429, { error: 'limit', usage: admission.usage })
    }
    if (inFlight) return failure(response, 'busy')
    try {
      admission.commit()
    } catch {
      ledger = undefined
      return failure(response, 'unavailable')
    }
    inFlight = admission.key
    try {
      const reply = await generateBetrayalsDialogue(input, {
        apiKey: activeKey,
        signal: AbortSignal.timeout(timeout),
        fetchProvider,
      })
      if (!reply) return failure(response, 'unavailable')
      try {
        ledger.settle(admission.key, reply)
      } catch {
        ledger = undefined
        return failure(response, 'unavailable')
      }
      respond(response, 200, reply)
    } catch {
      failure(response, 'unavailable')
    } finally {
      inFlight = undefined
    }
  }

  return createServer(
    { headersTimeout: 5000, requestTimeout: 10_000, connectionsCheckingInterval: 1000 },
    (request, response) => {
      if (!allowedLocalRequest(request)) return failure(response, 'invalid')
      const [path, query] = (request.url ?? '').split('?', 2)
      if (request.method === 'GET' && path === api + '/status') {
        const connection = status()
        if (!query || !ledger || !connection.available) return respond(response, 200, connection)
        const scope = parseBetrayalsUsageQuery(new URLSearchParams(query))
        if (!scope) return failure(response, 'invalid')
        return respond(response, 200, { ...connection, usage: ledger.usage(scope, now()) })
      }
      if (request.method === 'POST' && request.url === api + '/connect') {
        return void connect(request, response)
      }
      if (request.method === 'POST' && request.url === `${api}/chat`) {
        return void chat(request, response)
      }
      respond(response, 404, { error: 'invalid' })
    }
  )
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createBetrayalsLiveServer().listen(defaultPort, '127.0.0.1', () => {
    console.log(`Betrayals Live gateway listening on http://127.0.0.1:${defaultPort}`)
  })
}
