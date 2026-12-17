import assert from 'node:assert/strict'
import test from 'node:test'
import { createBetrayalsLiveHandler } from '../../supabase/functions/betrayals-live/handler.mjs'

const origin = 'capacitor://localhost'
const backend = 'https://betrayals.example.invalid'
const player = 'a53ee2f4-3c45-4f66-9c2c-7f046ef3bc81'
const token = 'Bearer supabase-session-fixture'
const scope = { seasonId: 'season-2', day: 2, room: 'private' }
const usage = { turnsLeft: 5, seasonLeft: 285, seasonLimit: 300, initiativeAvailable: false }
const turn = {
  ...scope,
  requestId: 'turn-2',
  locale: 'en',
  message: 'What did you make of the vote?',
  context: '',
  history: [],
  speakers: [{ id: 'ivy', name: 'Ivy', context: 'Careful and decisive.' }],
}

function request(path, { method = 'GET', authorization = token, body, from = origin } = {}) {
  return new Request(`${backend}/functions/v1/betrayals-live${path}`, {
    method,
    headers: {
      ...(authorization && { authorization }),
      ...(from && { origin: from }),
      ...(body && { 'content-type': 'application/json' }),
    },
    body: body && JSON.stringify(body),
  })
}

function setup({ geminiKey = 'gemini-fixture', allowance = { kind: 'admitted' } } = {}) {
  const rpc = []
  const provider = []
  const handler = createBetrayalsLiveHandler({
    url: backend,
    geminiKey,
    publishableKey: 'sb_publishable_test',
    serviceKey: 'sb_secret_test',
    fetchBackend: async (url, init) => {
      if (url === `${backend}/auth/v1/user`) {
        assert.equal(init.headers.apikey, 'sb_publishable_test')
        return init.headers.Authorization === token
          ? Response.json({ role: 'authenticated', id: player })
          : Response.json({}, { status: 401 })
      }
      assert.equal(url, `${backend}/rest/v1/rpc/betrayals_live_allowance`)
      assert.equal(init.headers.apikey, 'sb_secret_test')
      const body = JSON.parse(init.body)
      rpc.push(body)
      return Response.json(body.p_request ? allowance : { kind: 'status', usage })
    },
    fetchProvider: async (url, init) => {
      assert.equal(init.headers['x-goog-api-key'], geminiKey)
      provider.push({ url, body: JSON.parse(init.body) })
      return Response.json({
        candidates: [
          {
            finishReason: 'STOP',
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    lines: [{ speakerId: 'ivy', text: 'I wanted to hear their reason first.' }],
                    relationship: 'warmer',
                  }),
                },
              ],
            },
          },
        ],
      })
    },
  })
  return { handler, rpc, provider }
}

test('the hosted app uses authenticated status and native CORS without spending a turn', async () => {
  const { handler, rpc, provider } = setup()
  const path = '/status?' + new URLSearchParams(scope)
  const preflight = await handler(request(path, { method: 'OPTIONS', authorization: '' }))
  assert.equal(preflight.status, 204)
  assert.equal(preflight.headers.get('access-control-allow-origin'), origin)

  const response = await handler(request(path))
  assert.deepEqual(await response.json(), { available: true, usage })
  assert.equal(rpc[0].p_player, player)
  assert.equal(rpc[0].p_request, null)
  assert.equal(provider.length, 0)
})

test('a hosted turn is charged to the authenticated player before requesting dialogue', async () => {
  const { handler, rpc, provider } = setup()
  const response = await handler(
    request('/chat', { method: 'POST', body: { ...turn, player: 'spoofed-player' } })
  )
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), {
    lines: [{ speakerId: 'ivy', text: 'I wanted to hear their reason first.' }],
    relationship: 'warmer',
  })
  assert.deepEqual(rpc, [
    {
      p_player: player,
      p_season: scope.seasonId,
      p_day: scope.day,
      p_room: scope.room,
      p_after_vote: false,
      p_initiative: false,
      p_request: turn.requestId,
    },
  ])
  assert.equal(provider.length, 1)
  assert.ok(JSON.stringify(provider[0].body).includes(turn.message))
})

test('missing credentials, invalid callers and oversized turns never invoke Gemini', async () => {
  const unconfigured = setup({ geminiKey: '' })
  const unavailable = await unconfigured.handler(request('/status?' + new URLSearchParams(scope)))
  assert.deepEqual(await unavailable.json(), { available: false })

  const { handler, rpc, provider } = setup()
  const invalid = [
    [request('/connect', { method: 'POST', body: { key: 'other-key' } }), 404],
    [request('/chat', { method: 'POST', body: turn, from: 'https://elsewhere.test' }), 403],
    [request('/chat', { method: 'POST', body: turn, authorization: '' }), 401],
    [
      request('/chat', { method: 'POST', body: turn, authorization: 'Bearer forged-id-token-123' }),
      401,
    ],
    [request('/chat', { method: 'POST', body: { ...turn, extra: 'x'.repeat(16_384) } }), 400],
  ]
  for (const [invalidRequest, status] of invalid) {
    assert.equal((await handler(invalidRequest)).status, status)
  }
  assert.equal(rpc.length, 0)
  assert.equal(provider.length, 0)
})

test('project capacity and duplicate turns fall back without another provider request', async () => {
  for (const [allowance, status] of [
    [{ kind: 'limit', usage: { ...usage, turnsLeft: 0, reason: 'capacity' } }, 429],
    [{ kind: 'busy' }, 409],
    [{ kind: 'duplicate' }, 503],
  ]) {
    const { handler, provider } = setup({ allowance })
    const response = await handler(request('/chat', { method: 'POST', body: turn }))
    assert.equal(response.status, status)
    if (allowance.usage) assert.deepEqual((await response.json()).usage, allowance.usage)
    assert.equal(provider.length, 0)
  }
})
