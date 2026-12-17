import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { createBetrayalsLiveServer } from './betrayals.mjs'
import { defaultLimits } from './betrayalsLedger.mjs'

const fakeKey = 'test-key-not-a-secret'
const speaker = { id: 'guest-1', name: 'Noor', context: 'Reserved and strategic' }
const anotherSpeaker = { id: 'guest-2', name: 'Elias', context: 'Blunt and outspoken' }

function payload(changes = {}) {
  return {
    seasonId: 'season-1',
    requestId: 'request-1',
    day: 1,
    locale: 'en',
    room: 'private',
    message: 'Should we mention the challenge?',
    context: 'The challenge finished before dinner.',
    speakers: [speaker],
    history: [],
    ...changes,
  }
}

function providerReply(lines, relationship, tableReaction) {
  return Response.json({
    candidates: [
      {
        finishReason: 'STOP',
        content: {
          role: 'model',
          parts: [{ text: JSON.stringify({ lines, relationship, tableReaction }) }],
        },
      },
    ],
  })
}

async function setup(t, options = {}) {
  const directory = await mkdtemp(join(tmpdir(), 'betrayals-live-test-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const file = options.file ?? join(directory, 'requests.jsonl')
  const lines = [{ speakerId: speaker.id, text: 'I would see who brings it up first.' }]
  const server = createBetrayalsLiveServer({
    apiKey: fakeKey,
    fetchProvider: async () => providerReply(lines),
    ...options,
    file,
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise((resolve) => server.close(resolve)))
  const origin = `http://127.0.0.1:${server.address().port}`
  async function send(input, headers = {}, path = 'chat') {
    const response = await fetch(`${origin}/api/betrayals-live/${path}`, {
      method: input === undefined ? 'GET' : 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: input === undefined ? undefined : JSON.stringify(input),
    })
    return { status: response.status, data: await response.json() }
  }
  return { file, origin, send, lines }
}

test('requires a configured key and accepts only same-origin local traffic', async (t) => {
  const unconfigured = await setup(t, { apiKey: '' })
  assert.deepEqual(await unconfigured.send(undefined, {}, 'status'), {
    status: 200,
    data: { available: false, reason: 'key-required' },
  })
  assert.equal((await unconfigured.send(payload())).status, 503)
  const { origin, send } = await setup(t)
  assert.equal((await send(payload(), { origin: 'https://other.example' })).status, 400)
  assert.equal((await send(payload(), { origin, 'sec-fetch-site': 'cross-site' })).status, 400)
  assert.equal((await send(payload(), { 'content-type': 'text/plain' })).status, 400)
  assert.equal((await send(payload(), { origin, 'sec-fetch-site': 'same-origin' })).status, 200)
})

test('validates a separate Gemini key before using it without recording it', async (t) => {
  const dedicatedKey = 'betrayals-fixture-key-only'
  const lines = [{ speakerId: speaker.id, text: 'I would see who brings it up first.' }]
  const calls = []
  const { send, file, origin } = await setup(t, {
    apiKey: '',
    async fetchProvider(url, request) {
      calls.push(request.method ?? 'GET')
      assert.equal(request.redirect, 'error')
      assert.match(url, /^https:\/\/generativelanguage\.googleapis\.com\//)
      if (request.method === 'POST') {
        assert.equal(request.headers['x-goog-api-key'], dedicatedKey)
        return providerReply(lines)
      }
      assert.equal(request.body, undefined)
      return new Response(null, {
        status: request.headers['x-goog-api-key'] === dedicatedKey ? 200 : 403,
      })
    },
  })
  const connect = (key, headers = { origin }) => send({ key }, headers, 'connect')
  assert.equal((await connect(dedicatedKey, { origin: 'https://other.example' })).status, 400)
  assert.equal((await connect('short')).status, 400)
  assert.deepEqual(calls, [])
  assert.deepEqual(await connect(fakeKey), { status: 422, data: { error: 'key-rejected' } })
  assert.equal((await send(payload())).status, 503)
  assert.deepEqual(await connect(dedicatedKey), { status: 200, data: { available: true } })
  assert.deepEqual(await send(payload()), { status: 200, data: { lines } })
  assert.deepEqual(calls, ['GET', 'GET', 'POST'])
  assert.doesNotMatch(await readFile(file, 'utf8'), /betrayals-fixture-key-only/)
})

test('uses one bounded request for an ordered AI-to-AI exchange without a player message', async (t) => {
  const lines = [
    { speakerId: speaker.id, text: 'Elias, pourquoi as-tu changé d’avis ?' },
    { speakerId: anotherSpeaker.id, text: 'Le résultat du défi a changé la donne.' },
  ]
  let upstreamCalls = 0
  const { send, file } = await setup(t, {
    async fetchProvider(url, request) {
      upstreamCalls += 1
      assert.match(
        url,
        /^https:\/\/generativelanguage\.googleapis\.com\/v1beta\/models\/gemini-3\.1-flash-lite:generateContent$/
      )
      assert.equal(request.headers['x-goog-api-key'], fakeKey)
      assert.equal(request.redirect, 'error')
      const body = JSON.parse(request.body)
      const scene = JSON.parse(body.contents[0].parts[0].text)
      assert.equal(scene.message, '')
      assert.match(body.systemInstruction.parts[0].text, /Speak French/)
      assert.match(body.systemInstruction.parts[0].text, /Do not invent a player line/)
      assert.match(body.systemInstruction.parts[0].text, /at most 115 characters/)
      assert.equal(body.generationConfig.maxOutputTokens, 230)
      assert.equal(body.generationConfig.responseJsonSchema.properties.lines.maxItems, 2)
      return providerReply(lines)
    },
  })
  assert.deepEqual(
    await send(
      payload({
        locale: 'fr',
        room: 'table',
        speakers: [speaker, anotherSpeaker],
        message: '',
        initiative: true,
      })
    ),
    { status: 200, data: { lines } }
  )
  assert.equal(upstreamCalls, 1)
  assert.doesNotMatch(
    await readFile(file, 'utf8'),
    /test-key-not-a-secret|The challenge finished before dinner/
  )
})

test('retains a private connection outcome on replay and ignores it for group dialogue', async (t) => {
  let dispatched = 0
  const lines = [{ speakerId: speaker.id, text: 'I appreciate your honesty.' }]
  const { send } = await setup(t, {
    fetchProvider: async () => {
      dispatched += 1
      return providerReply(lines, 'warmer')
    },
  })
  const expected = { status: 200, data: { lines, relationship: 'warmer' } }
  assert.deepEqual(await send(payload()), expected)
  assert.deepEqual(await send(payload()), expected)
  assert.equal(dispatched, 1)
  assert.deepEqual(await send(payload({ requestId: 'group', room: 'table' })), {
    status: 200,
    data: { lines },
  })
})

test('returns a scoped Round Table reaction in the same request and retains it on replay', async (t) => {
  const lines = [{ speakerId: speaker.id, text: 'I heard what you said.' }]
  const tableReaction = { tone: 'hostile', targetId: speaker.id }
  let upstreamCalls = 0
  const { send } = await setup(t, {
    async fetchProvider(_url, request) {
      upstreamCalls++
      const { generationConfig } = JSON.parse(request.body)
      assert.deepEqual(
        generationConfig.responseJsonSchema.properties.tableReaction.properties.targetId.enum,
        ['', speaker.id]
      )
      return providerReply(
        lines,
        undefined,
        upstreamCalls === 1 ? tableReaction : { ...tableReaction, targetId: 'absent' }
      )
    },
  })
  const request = payload({ room: 'table', message: 'Noor, shut up.' })
  assert.deepEqual(await send(request), { status: 200, data: { lines, tableReaction } })
  assert.deepEqual(await send(request), { status: 200, data: { lines, tableReaction } })
  assert.equal(upstreamCalls, 1)
  assert.deepEqual(await send({ ...request, requestId: 'invalid-target' }), {
    status: 200,
    data: { lines },
  })
})

test('discards a provider reply with unknown or incorrectly ordered speakers', async (t) => {
  let upstreamCalls = 0
  const { send } = await setup(t, {
    async fetchProvider() {
      upstreamCalls += 1
      return providerReply([{ speakerId: anotherSpeaker.id, text: 'Wrong seat.' }])
    },
  })
  const unavailable = { status: 503, data: { error: 'unavailable' } }
  assert.deepEqual(await send(payload()), unavailable)
  assert.deepEqual(await send(payload()), unavailable)
  assert.equal(upstreamCalls, 1)
})

test('rejects invalid speaker rosters, private history audiences, oversized requests and blanks before dispatch', async (t) => {
  const { send } = await setup(t, {
    fetchProvider: () => assert.fail('invalid input reached the provider'),
  })
  const invalid = { status: 400, data: { error: 'invalid' } }
  for (const change of [
    { speakers: [speaker, anotherSpeaker] },
    { speakers: [speaker, speaker], room: 'table' },
    { history: [{ speakerId: anotherSpeaker.id, text: 'A separate private chat.' }] },
    { initiative: true, message: '' },
    { initiative: true, room: 'conclave' },
    { message: ' '.repeat(281) },
    { message: '' },
    { extra: 'x'.repeat(16_384) },
  ]) {
    assert.deepEqual(await send(payload(change)), invalid)
  }
})

test('paces all 300 turns over 25 days and reserves the Round Table and evening conversations', async (t) => {
  let time = 0
  const { send, file, lines } = await setup(t, { now: () => time })
  for (let day = 1; day <= 25; day += 1) {
    time += 60_001
    const opening = await send(undefined, {}, `status?seasonId=season-1&day=${day}&room=private`)
    const privateTurns = day === 1 ? 13 : day === 25 ? 1 : 7
    assert.equal(opening.data.usage.turnsLeft, privateTurns)
    assert.equal(opening.data.usage.powerLimit, privateTurns)
    for (let turn = 1; turn <= privateTurns; turn += 1) {
      time += 60_001
      assert.equal((await send(payload({ day, requestId: `private-${day}-${turn}` }))).status, 200)
    }
    const privateLimit = await send(payload({ day, requestId: `private-limit-${day}` }))
    assert.equal(privateLimit.status, 429)
    assert.equal(privateLimit.data.usage.reason, 'room-reserve')
    assert.equal(privateLimit.data.usage.powerLimit, privateTurns)
    assert.equal(
      (await send(payload({ day, requestId: `table-${day}`, room: 'table' }))).status,
      200
    )
    assert.equal(
      (await send(payload({ day, requestId: 'table-second-' + day, room: 'table' }))).status,
      200
    )
    const tableLimit = await send(payload({ day, requestId: `table-limit-${day}`, room: 'table' }))
    assert.equal(tableLimit.status, 429)
    assert.equal(tableLimit.data.usage.reason, 'room-reserve')
    const evening = await send(
      undefined,
      {},
      'status?seasonId=season-1&day=' + day + '&room=private&afterVote=true'
    )
    assert.equal(evening.data.usage.turnsLeft, 2)
    for (let turn = 1; turn <= 2; turn += 1) {
      assert.equal(
        (await send(payload({ day, afterVote: true, requestId: 'evening-' + day + '-' + turn })))
          .status,
        200
      )
    }
    assert.equal(
      (await send(payload({ day, requestId: `conclave-${day}`, room: 'conclave' }))).status,
      200
    )
    const status = await send(undefined, {}, `status?seasonId=season-1&day=${day}&room=private`)
    assert.equal(status.data.usage.turnsLeft, 0)
    assert.equal(status.data.usage.seasonLeft, Math.max(0, 294 - 12 * day))
  }

  let calls = 0
  const restarted = await setup(t, {
    file,
    now: () => time + 60_001,
    async fetchProvider() {
      calls += 1
      return providerReply(lines)
    },
  })
  assert.equal(
    (await restarted.send(payload({ requestId: 'extra', day: 26 }))).data.usage.reason,
    'season'
  )
  assert.deepEqual(await restarted.send(payload({ requestId: 'private-1-1' })), {
    status: 200,
    data: { lines },
  })
  assert.equal(
    (await restarted.send(payload({ requestId: 'private-1-1', message: 'Different.' }))).status,
    400
  )
  assert.equal(calls, 0)
  assert.equal((await restarted.send(payload({ seasonId: 'season-2' }))).status, 200)
  assert.equal(calls, 1)
})

test('permits one guest-led exchange per game day across both group rooms', async (t) => {
  const { send } = await setup(t)
  const initiative = { message: '', initiative: true }
  assert.equal((await send(payload({ ...initiative, room: 'table' }))).status, 200)
  const second = await send(payload({ ...initiative, room: 'conclave', requestId: 'second' }))
  assert.equal(second.status, 429)
  assert.equal(second.data.usage.initiativeAvailable, false)
  assert.equal(second.data.usage.reason, undefined)
  assert.equal((await send(payload({ room: 'conclave', requestId: 'player-led' }))).status, 200)
  assert.equal(
    (await send(payload({ ...initiative, room: 'conclave', day: 2, requestId: 'new-day' }))).status,
    200
  )
})

test('allows more turns after a quiet early season, up to 30 on one day', async (t) => {
  let time = 50_000
  const { send } = await setup(t, { now: () => time })
  for (let turn = 1; turn <= 30; turn += 1) {
    time += 60_001
    assert.equal(
      (await send(payload({ day: 5, room: 'conclave', requestId: `carry-${turn}` }))).status,
      200
    )
  }
  const exhausted = await send(payload({ day: 5, room: 'conclave', requestId: 'carry-limit' }))
  assert.equal(exhausted.data.usage.reason, 'day')
  assert.equal(exhausted.data.usage.seasonLeft, 270)
  assert.equal((await send(payload({ day: 6, requestId: 'tomorrow' }))).status, 200)
})

test('only dispatches one request at a time even across season IDs', async (t) => {
  let dispatches = 0
  const providerStarted = Promise.withResolvers()
  const providerReplyReady = Promise.withResolvers()
  const { send, lines } = await setup(t, {
    async fetchProvider() {
      dispatches += 1
      if (dispatches > 1) return providerReply([{ speakerId: speaker.id, text: 'A new season.' }])
      providerStarted.resolve()
      return providerReplyReady.promise
    },
  })
  const first = send(payload())
  await providerStarted.promise
  assert.deepEqual(await send(payload()), { status: 409, data: { error: 'busy' } })
  assert.deepEqual(await send(payload({ seasonId: 'season-2' })), {
    status: 409,
    data: { error: 'busy' },
  })
  providerReplyReady.resolve(providerReply(lines))
  assert.equal((await first).status, 200)
  assert.equal((await send(payload({ seasonId: 'season-2' }))).status, 200)
})

test('times out a provider request and keeps its admission across restart', async (t) => {
  const initial = await setup(t, {
    timeout: 50,
    fetchProvider(_url, { signal }) {
      return new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason), { once: true })
      })
    },
  })
  assert.equal((await initial.send(payload())).status, 503)
  const restarted = await setup(t, { file: initial.file })
  assert.equal((await restarted.send(payload())).status, 503)
  assert.equal((await restarted.send(payload({ requestId: 'fresh' }))).status, 200)
})

test('shares the rolling request cap across seasons and preserves the season cap across days', async (t) => {
  let time = 0
  const { send } = await setup(t, {
    now: () => time,
    limits: { ...defaultLimits, season: 2, minute: 1 },
  })
  assert.equal((await send(payload({ room: 'conclave' }))).status, 200)
  assert.equal((await send(payload({ seasonId: 'season-2', room: 'conclave' }))).status, 429)
  time += 60_000
  assert.equal((await send(payload({ requestId: 'second', day: 2, room: 'conclave' }))).status, 200)
  time += 60_000
  assert.equal((await send(payload({ requestId: 'third', day: 3, room: 'conclave' }))).status, 429)
  assert.equal((await send(payload({ seasonId: 'season-2', room: 'conclave' }))).status, 200)
})

test('fails closed on an incomplete persisted receipt', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'betrayals-live-ledger-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const file = join(directory, 'requests.jsonl')
  await writeFile(file, '{"type":"admit"')
  const { send } = await setup(t, {
    file,
    fetchProvider: () => assert.fail('damaged ledger allowed provider dispatch'),
  })
  assert.deepEqual(await send(undefined, {}, 'status'), {
    status: 200,
    data: { available: false, reason: 'ledger-unavailable' },
  })
  assert.equal((await send(payload())).status, 503)
})
