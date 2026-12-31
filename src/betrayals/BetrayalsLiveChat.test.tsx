import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BetrayalsLiveChat } from './BetrayalsLiveChat'
import { PLAYER_SAFETY_KEY } from '../safety/playerSafety'
import {
  forgetBetrayalsLiveHistorySince,
  keepLiveHistory,
  prepareBetrayalsLiveTurn,
  sendBetrayalsLiveTurn,
  type BetrayalsLiveRoom,
} from './betrayalsLiveClient'

const beta = vi.hoisted(() => ({ hosted: false }))

vi.mock('./qaBuild', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./qaBuild')>()),
  get IS_BETRAYALS_LIVE_HOSTED() {
    return beta.hosted
  },
}))

vi.mock('../services/backend/config', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/backend/config')>()),
  getBackendConfig: () => ({
    url: 'https://betrayals.example.invalid',
    key: 'sb_publishable_test',
  }),
}))

vi.mock('../services/backend/supabaseTransport', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/backend/supabaseTransport')>()),
  authenticatedBackend: async () => ({
    client: {
      auth: { getSession: async () => ({ data: { session: { access_token: 'guest-test' } } }) },
    },
  }),
}))

const privateRoom: BetrayalsLiveRoom = {
  seasonId: 'live-season-one',
  day: 2,
  room: 'private',
  locale: 'en',
  scope: 'kian',
  speakers: [{ id: 'kian', name: 'Kian', context: 'Careful and loyal to his friends.' }],
  context: 'The guests are gathering before dinner.',
}

const tableRoom: BetrayalsLiveRoom = {
  ...privateRoom,
  room: 'table',
  scope: 'table:2',
  speakers: [...privateRoom.speakers, { id: 'ivy', name: 'Ivy', context: 'Direct and decisive.' }],
}

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status })
}

describe('Betrayals Live chat', () => {
  const post = vi.fn<(input: RequestInit) => Promise<Response>>()

  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    post.mockReset()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) =>
        init?.method === 'POST' ? post(init) : json({ available: true })
      )
    )
  })

  afterEach(() => {
    beta.hosted = false
    vi.unstubAllGlobals()
  })

  const askForConsent = (message = 'Hello') => {
    fireEvent.change(screen.getByRole('textbox', { name: 'Your message' }), {
      target: { value: message },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
  }

  const allowLiveChat = () => {
    askForConsent()
    fireEvent.click(screen.getByRole('button', { name: 'Allow Live' }))
  }

  const readyToChat = () =>
    waitFor(() => expect(screen.getByRole('textbox', { name: 'Your message' })).toBeEnabled())

  async function send(text: string) {
    const field = screen.getByRole('textbox', { name: 'Your message' })
    fireEvent.change(field, { target: { value: text } })
    const button = screen.getByRole('button', { name: 'Send' })
    expect(button).toBeEnabled()
    fireEvent.click(button)
  }

  it('asks only on first send; persists permission per profile, but never transfers it', async () => {
    beta.hosted = true
    localStorage.setItem(PLAYER_SAFETY_KEY, JSON.stringify({ version: 1, ageBand: 'adult' }))
    const room = { ...privateRoom, consentProfileId: 'profile-a' }
    const onOpen = vi.fn()
    const first = render(
      <BetrayalsLiveChat room={room} fallback={{ label: 'Castle actions', onOpen }} />
    )
    expect(screen.getByRole('textbox', { name: 'Your message' })).toBeVisible()
    expect(screen.queryByText(/OpenAI or Google Gemini/)).toBeNull()
    expect(fetch).not.toHaveBeenCalled()
    askForConsent('My first message')
    expect(screen.getByText(/OpenAI or Google Gemini/)).toBeVisible()
    expect(fetch).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }))
    expect(onOpen).toHaveBeenCalledOnce()
    expect(screen.queryByRole('textbox', { name: 'Your message' })).toBeNull()
    expect(fetch).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Enable Live' }))
    expect(screen.getByText(/OpenAI or Google Gemini/)).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Allow Live' }))
    await readyToChat()
    first.unmount()

    sessionStorage.clear()
    const otherSeason = { ...room, seasonId: 'other-live-season' }
    const second = render(<BetrayalsLiveChat room={otherSeason} />)
    await readyToChat()
    expect(screen.queryByText(/OpenAI or Google Gemini/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Turn off Live' })).toBeVisible()
    const otherProfile = { ...otherSeason, consentProfileId: 'profile-b' }
    second.rerender(<BetrayalsLiveChat room={otherProfile} />)
    expect(screen.queryByRole('button', { name: 'Turn off Live' })).toBeNull()
    const requestsBeforeAttempt = vi.mocked(fetch).mock.calls.length
    askForConsent('A different player')
    expect(screen.getByText(/OpenAI or Google Gemini/)).toBeVisible()
    expect(fetch).toHaveBeenCalledTimes(requestsBeforeAttempt)
    second.rerender(<BetrayalsLiveChat room={room} />)
    await readyToChat()
    const requestsBeforeWithdrawal = vi.mocked(fetch).mock.calls.length
    fireEvent.click(screen.getByRole('button', { name: 'Turn off Live' }))
    expect(screen.queryByRole('textbox', { name: 'Your message' })).toBeNull()
    const turn = prepareBetrayalsLiveTurn(room, [], 'What happened?', false)
    const result = await sendBetrayalsLiveTurn(
      turn,
      'withdrawn',
      new AbortController().signal,
      undefined,
      room
    )
    expect(result).toEqual({ error: 'unavailable' })
    expect(fetch).toHaveBeenCalledTimes(requestsBeforeWithdrawal)
    second.unmount()
    sessionStorage.clear()
    render(<BetrayalsLiveChat room={otherSeason} />)
    expect(screen.getByRole('button', { name: 'Enable Live' })).toBeVisible()
    expect(screen.queryByText(/OpenAI or Google Gemini/)).toBeNull()
    expect(fetch).toHaveBeenCalledTimes(requestsBeforeWithdrawal)
  })

  it('preserves the first draft after permission without sending it before explicit approval', async () => {
    beta.hosted = true
    localStorage.setItem(PLAYER_SAFETY_KEY, JSON.stringify({ version: 1, ageBand: 'adult' }))
    const room = { ...privateRoom, consentProfileId: 'profile-first' }
    const firstMessage = 'Who did you speak to?'
    render(<BetrayalsLiveChat room={room} />)
    askForConsent(firstMessage)
    expect(fetch).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Allow Live' }))
    await readyToChat()
    expect(screen.getByRole('textbox', { name: 'Your message' })).toHaveValue(firstMessage)
    expect(post).not.toHaveBeenCalled()
    post.mockResolvedValueOnce(json({ lines: [{ speakerId: 'kian', text: 'I spoke to Ivy.' }] }))
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByText('I spoke to Ivy.')).toBeVisible()
    expect(JSON.parse(String(post.mock.calls[0][0].body))).not.toHaveProperty('consentProfileId')
  })

  it('keeps non-profile consent session-scoped and does not upgrade old grants', async () => {
    beta.hosted = true
    localStorage.setItem(PLAYER_SAFETY_KEY, JSON.stringify({ version: 1, ageBand: 'adult' }))
    sessionStorage.setItem('betrayals-live:ai-permission:v1:' + privateRoom.seasonId, 'granted')
    const first = render(<BetrayalsLiveChat room={privateRoom} />)
    expect(screen.queryByRole('button', { name: 'Turn off Live' })).toBeNull()
    expect(fetch).not.toHaveBeenCalled()
    allowLiveChat()
    await readyToChat()
    first.unmount()
    sessionStorage.clear()
    render(<BetrayalsLiveChat room={privateRoom} />)
    expect(screen.queryByRole('button', { name: 'Turn off Live' })).toBeNull()
    expect(screen.getByRole('textbox', { name: 'Your message' })).toBeVisible()
  })

  it('keeps chat folded after a season revision while preserving the draft', async () => {
    const { rerender } = render(<BetrayalsLiveChat room={privateRoom} />)
    await readyToChat()
    fireEvent.change(screen.getByRole('textbox', { name: 'Your message' }), {
      target: { value: 'Could we talk after dinner?' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Fold Live Chat' }))
    rerender(<BetrayalsLiveChat room={{ ...privateRoom, revision: 1 }} />)
    const expand = screen.getByRole('button', { name: 'Expand Live Chat' })
    expect(expand).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('textbox', { name: 'Your message' })).toBeNull()
    fireEvent.click(expand)
    await readyToChat()
    expect(screen.getByRole('textbox', { name: 'Your message' })).toHaveValue(
      'Could we talk after dinner?'
    )
  })

  it('recovers the exact hosted turn after reopening and applies its Energy charge once', async () => {
    beta.hosted = true
    localStorage.setItem(PLAYER_SAFETY_KEY, JSON.stringify({ version: 1, ageBand: 'adult' }))
    const onReply = vi.fn()
    const reply = 'I heard what you said at the table.'
    post
      .mockRejectedValueOnce(new Error('Connection interrupted'))
      .mockResolvedValueOnce(json({ lines: [{ speakerId: 'kian', text: reply }], energyCost: 1 }))
    const first = render(<BetrayalsLiveChat room={privateRoom} energy={2} onReply={onReply} />)
    allowLiveChat()
    await readyToChat()
    await send('Did the vote change your mind?')
    await screen.findByRole('button', { name: 'Check reply' })
    first.unmount()
    render(<BetrayalsLiveChat room={privateRoom} energy={2} onReply={onReply} />)
    fireEvent.click(screen.getByRole('button', { name: 'Check reply' }))
    expect(await screen.findByText(reply)).toBeVisible()
    expect(post).toHaveBeenCalledTimes(2)
    expect(post.mock.calls[0][0].body).toBe(post.mock.calls[1][0].body)
    expect(onReply).toHaveBeenCalledTimes(1)
    expect(onReply).toHaveBeenCalledWith(
      JSON.parse(String(post.mock.calls[0][0].body)).requestId,
      undefined,
      1
    )
    expect(screen.queryByRole('button', { name: 'Check reply' })).toBeNull()
  })

  it('uses a single VIP offer and keeps Castle actions available after the free chats', async () => {
    post.mockImplementationOnce(async () => {
      vi.mocked(fetch).mockResolvedValueOnce(
        json({
          available: true,
          usage: {
            turnsLeft: 0,
            powerLimit: 5,
            seasonLeft: 99,
            seasonLimit: 120,
            initiativeAvailable: false,
            reason: 'vip',
          },
        })
      )
      return json({ lines: [{ speakerId: 'kian', text: 'Meet me after dinner.' }] })
    })
    render(
      <BetrayalsLiveChat
        room={privateRoom}
        fallback={{ label: 'Castle actions', onOpen: vi.fn() }}
      />
    )
    await readyToChat()
    await send('Could we talk after dinner?')
    const gate = await screen.findByRole('region', { name: 'Live Chat pauses here' })
    expect(screen.getByText('Meet me after dinner.')).toBeVisible()
    expect(within(gate).getByRole('link', { name: 'Explore VIP' })).toHaveAttribute(
      'href',
      '#/store/vip'
    )
    expect(within(gate).getByRole('button', { name: 'Already VIP?' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Castle actions' })).toBeEnabled()
    expect(screen.queryByRole('textbox', { name: 'Your message' })).not.toBeInTheDocument()
  })

  it('shows both warnings and switches to Castle actions with appeal instructions on suspension', async () => {
    post
      .mockResolvedValueOnce(json({ error: 'live-chat-warning' }, 422))
      .mockResolvedValueOnce(json({ error: 'live-chat-final-warning' }, 422))
      .mockResolvedValueOnce(json({ error: 'live-chat-revoked' }, 403))
    const onOpen = vi.fn()
    render(<BetrayalsLiveChat room={privateRoom} fallback={{ label: 'Castle actions', onOpen }} />)
    await readyToChat()
    await send('First message')
    expect(await screen.findByRole('alert')).toHaveTextContent('The Big Eye Keep it respectful')
    await send('Another message')
    expect(await screen.findByRole('alert')).toHaveTextContent('Final warning')
    await send('Third message')
    expect(await screen.findByRole('alert')).toHaveTextContent('support@kolequant.xyz')
    expect(screen.getByRole('textbox', { name: 'Your message' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Castle actions' }))
    expect(onOpen).toHaveBeenCalledOnce()
  })

  it('depletes Power on a Live reply and reveals Total Power below one tenth', async () => {
    const usage = {
      turnsLeft: 10,
      powerLimit: 13,
      seasonLeft: 30,
      seasonLimit: 300,
      initiativeAvailable: false,
    }
    vi.mocked(fetch).mockResolvedValueOnce(json({ available: true, usage }))
    post.mockImplementationOnce(async () => {
      vi.mocked(fetch).mockResolvedValueOnce(
        json({ available: true, usage: { ...usage, turnsLeft: 9, seasonLeft: 29 } })
      )
      return json({ lines: [{ speakerId: 'kian', text: 'I heard the same.' }] })
    })
    render(<BetrayalsLiveChat room={privateRoom} />)
    expect(await screen.findByRole('meter', { name: 'Power' })).toHaveAttribute(
      'aria-valuenow',
      '77'
    )
    expect(screen.queryByRole('meter', { name: 'Total Power' })).toBeNull()
    await send('What did you hear?')
    expect(await screen.findByRole('meter', { name: 'Total Power' })).toBeVisible()
    expect(screen.getByRole('meter', { name: 'Power' })).toHaveAttribute('aria-valuenow', '69')
    expect(screen.queryByText(/29\/300/)).toBeNull()
  })

  it('starts beta chat using a guest session and presents no key setup', async () => {
    beta.hosted = true
    localStorage.setItem(PLAYER_SAFETY_KEY, JSON.stringify({ version: 1, ageBand: 'adult' }))
    post.mockResolvedValueOnce(json({ lines: [{ speakerId: 'kian', text: 'I heard the same.' }] }))

    render(<BetrayalsLiveChat room={privateRoom} />)
    allowLiveChat()
    await readyToChat()
    expect(screen.queryByRole('button', { name: 'AI settings' })).toBeNull()
    expect(screen.queryByLabelText('Gemini API key')).toBeNull()
    await send('Did you hear the same rumor?')
    expect(await screen.findByText('I heard the same.')).toBeVisible()
    const [url, options] = vi.mocked(fetch).mock.calls.find(([, init]) => init?.method === 'POST')!
    expect(url).toBe('https://betrayals.example.invalid/functions/v1/betrayals-live/chat')
    expect(new Headers(options?.headers).get('authorization')).toBe('Bearer guest-test')
  })

  it('uses the recorded voters to correct earlier chat without spending a Live turn', async () => {
    const paxRoom: BetrayalsLiveRoom = {
      ...privateRoom,
      scope: 'private:pax',
      day: 3,
      speakers: [{ id: 'pax', name: 'Pax', context: '' }],
      ballotMemory: {
        humanId: 'human',
        guests: [
          { id: 'human', name: 'Georgi', originalName: 'Georgi' },
          { id: 'rey', name: 'Rey', originalName: 'Rey' },
          { id: 'lux', name: 'Lux', originalName: 'Lux' },
        ],
        tables: [
          {
            day: 2,
            blind: false,
            ballots: [
              { voterId: 'human', targetId: 'rey' },
              { voterId: 'lux', targetId: 'rey' },
            ],
          },
        ],
      },
    }
    keepLiveHistory(
      paxRoom,
      [],
      [
        { speakerId: 'player', text: 'Yeah but yesterday, do u remember who voted for Ret?' },
        { speakerId: 'pax', text: 'I thought Kian and Lux pushed the vote.' },
      ]
    )
    const onReply = vi.fn()
    const { unmount } = render(<BetrayalsLiveChat room={paxRoom} onReply={onReply} />)
    await readyToChat()
    await send('There were only 2 votes agains Rey. Do u recall who voted for him')
    const correction = 'On Day 2, the votes for Rey came from you and Lux.'
    expect(await screen.findByText(correction)).toBeVisible()
    expect(screen.getByText('Vote record')).toBeVisible()
    expect(onReply).toHaveBeenCalledWith(expect.any(String), undefined)
    expect(post).not.toHaveBeenCalled()
    unmount()
    render(<BetrayalsLiveChat room={paxRoom} />)
    expect(screen.getByText(correction)).toBeVisible()
  })

  it('answers a new competition result in an open conversation using the updated room', async () => {
    const waiting: BetrayalsLiveRoom = { ...privateRoom, castleFacts: { shieldWinners: [] } }
    const { rerender } = render(<BetrayalsLiveChat room={waiting} />)
    await readyToChat()
    await send('Who just won?')
    expect(
      await screen.findByText('There is no announced Immunity winner yet today.')
    ).toBeVisible()
    rerender(
      <BetrayalsLiveChat
        room={{
          ...waiting,
          revision: 1,
          castleFacts: { shieldWinners: [], immunityWinner: 'Rae' },
        }}
      />
    )
    await readyToChat()
    await send('Who just won?')
    expect(
      await screen.findByText('Rae won Full Immunity. We cannot banish them today.')
    ).toBeVisible()
    expect(post).not.toHaveBeenCalled()
    expect(screen.getByText('There is no announced Immunity winner yet today.')).toBeVisible()
  })

  it('screens a private vote-pact conversation through a plan change and the published vote', async () => {
    beta.hosted = true
    localStorage.setItem(PLAYER_SAFETY_KEY, JSON.stringify({ version: 1, ageBand: 'adult' }))
    post.mockImplementation(async () => json({ cleared: true }))
    const onReply = vi.fn()
    const withPact: BetrayalsLiveRoom = {
      ...privateRoom,
      castleFacts: {
        shieldWinners: [],
        privateVote: { open: true, pact: { target: 'Rey', status: 'agreed' } },
      },
    }
    const { rerender } = render(<BetrayalsLiveChat room={withPact} energy={2} onReply={onReply} />)
    allowLiveChat()
    await readyToChat()
    await send('Who are you voting for?')
    const pactReply = 'Our vote pact is for Rey. The ballot is still ahead.'
    expect(await screen.findByText(pactReply)).toBeVisible()

    await send('Who exactly?')
    await waitFor(() => expect(screen.getAllByText(pactReply)).toHaveLength(2))

    const immune: BetrayalsLiveRoom = {
      ...withPact,
      revision: 1,
      castleFacts: {
        shieldWinners: [],
        privateVote: { open: true, pact: { target: 'Rey', status: 'immune' } },
      },
    }
    rerender(<BetrayalsLiveChat room={immune} energy={2} onReply={onReply} />)
    await readyToChat()
    await send('Still?')
    expect(
      await screen.findByText('Our pact was about Rey. They have Full Immunity now.')
    ).toBeVisible()

    post.mockRejectedValueOnce(new Error('Connection interrupted'))
    await send('Who exactly?')
    await screen.findByRole('button', { name: 'Check reply' })
    const afterVote: BetrayalsLiveRoom = {
      ...immune,
      revision: 2,
      afterVote: true,
      castleFacts: { shieldWinners: [], privateVote: { open: false } },
      ballotMemory: {
        humanId: 'human',
        guests: [{ id: 'ivy', name: 'Ivy', originalName: 'Ivy' }],
        tables: [
          { day: privateRoom.day, blind: false, ballots: [{ voterId: 'kian', targetId: 'ivy' }] },
        ],
      },
    }
    rerender(<BetrayalsLiveChat room={afterVote} energy={2} onReply={onReply} />)
    fireEvent.click(screen.getByRole('button', { name: 'Check reply' }))
    expect(await screen.findByText('On Day 2, I voted for Ivy.')).toBeVisible()

    const screens = vi.mocked(fetch).mock.calls.filter(([, options]) => options?.method === 'POST')
    expect(screens).toHaveLength(5)
    for (const [url, options] of screens) {
      expect(url).toBe('https://betrayals.example.invalid/functions/v1/betrayals-live/screen')
      expect(JSON.parse(String(options?.body))).toMatchObject({ context: '', history: [] })
    }
    expect(screens[3][1]?.body).toBe(screens[4][1]?.body)
    expect(onReply).toHaveBeenCalledTimes(4)
    expect(onReply.mock.calls.every((args) => args.length === 2 && args[1] === undefined)).toBe(
      true
    )

    post.mockResolvedValueOnce(
      json({ lines: [{ speakerId: 'kian', text: 'Breakfast was quiet.' }] })
    )
    await send('How was breakfast?')
    expect(await screen.findByText('Breakfast was quiet.')).toBeVisible()
    const [url] = vi
      .mocked(fetch)
      .mock.calls.filter(([, options]) => options?.method === 'POST')
      .at(-1)!
    expect(url).toBe('https://betrayals.example.invalid/functions/v1/betrayals-live/chat')
  })

  it('connects a dedicated Gemini key in the current room and clears the password field', async () => {
    const fetchMock = vi.mocked(fetch)
    fetchMock.mockResolvedValueOnce(json({ available: false, reason: 'key-required' }))
    post.mockResolvedValueOnce(json({ error: 'key-rejected' }, 422))
    post.mockResolvedValueOnce(json({ available: true }))
    post.mockResolvedValueOnce(json({ lines: [{ speakerId: 'kian', text: 'I hear you.' }] }))

    render(<BetrayalsLiveChat room={privateRoom} />)
    expect(screen.queryByLabelText('Gemini API key')).toBeNull()
    fireEvent.click(await screen.findByRole('button', { name: 'AI settings' }))
    const connect = await screen.findByRole('button', { name: 'Connect Gemini' })
    const keyField = screen.getByLabelText('Gemini API key')
    const message = screen.getByRole('textbox', { name: 'Your message' })
    expect(message).toBeDisabled()
    fireEvent.change(keyField, { target: { value: 'fixture-key-rejected' } })
    fireEvent.click(connect)
    expect(await screen.findByText(/Gemini rejected this key/)).toBeVisible()
    expect(keyField).toHaveValue('')
    fireEvent.change(keyField, { target: { value: 'fixture-key-for-betrayals' } })
    fireEvent.click(connect)
    await readyToChat()
    expect(screen.queryByLabelText('Gemini API key')).toBeNull()
    await send('Hello Kian')
    expect(await screen.findByText('I hear you.')).toBeVisible()
    expect(fetchMock.mock.calls[2][0]).toBe('/api/betrayals-live/connect')
    expect(JSON.stringify(localStorage)).not.toContain('fixture-key-for-betrayals')
  })

  it('offers classic actions when Live runs out and resets availability on the next day', async () => {
    const usage = {
      turnsLeft: 1,
      powerLimit: 13,
      seasonLeft: 194,
      seasonLimit: 200,
      initiativeAvailable: false,
    }
    vi.mocked(fetch).mockResolvedValueOnce(json({ available: true, usage }))
    post.mockResolvedValueOnce(
      json(
        {
          error: 'limit',
          usage: { ...usage, turnsLeft: 0, reason: 'room-reserve' },
        },
        429
      )
    )
    const onOpen = vi.fn()
    const fallback = { label: 'Castle actions', onOpen }
    const { rerender } = render(<BetrayalsLiveChat room={privateRoom} fallback={fallback} />)
    await readyToChat()
    expect(screen.getByRole('meter', { name: 'Power' })).toHaveAttribute('aria-valuenow', '8')
    expect(screen.queryByRole('button', { name: 'Castle actions' })).toBeNull()

    await send('Who do you suspect?')
    const classic = await screen.findByRole('button', { name: 'Castle actions' })
    expect(screen.getByRole('meter', { name: 'Power' })).toHaveAttribute('aria-valuenow', '0')
    expect(screen.getByRole('textbox', { name: 'Your message' })).toBeDisabled()
    fireEvent.click(classic)
    expect(onOpen).toHaveBeenCalledOnce()

    rerender(<BetrayalsLiveChat room={{ ...privateRoom, day: 3 }} fallback={fallback} />)
    await readyToChat()
    expect(screen.queryByRole('button', { name: 'Castle actions' })).toBeNull()
  })

  it('lets a directly addressed guest outside the opening group answer first', async () => {
    let finishReply!: (response: Response) => void
    const reply = new Promise<Response>((resolve) => {
      finishReply = resolve
    })
    post.mockReturnValueOnce(reply)
    const room: BetrayalsLiveRoom = {
      ...tableRoom,
      opening: [{ speakerId: 'kian', text: 'I want to hear where everyone stands.' }],
      tableGuests: [...tableRoom.speakers, { id: 'noa', name: 'Noa', context: 'Patient.' }],
    }
    const discussion = render(<BetrayalsLiveChat room={room} />)
    await readyToChat()
    expect(screen.getByText('I want to hear where everyone stands.')).toBeVisible()
    await send('Noa, care to elaborate?')
    const thinking = screen.getByRole('status', { name: /The guests are thinking/ })
    expect(thinking).toHaveTextContent('Noa')
    expect(
      JSON.parse(String(post.mock.calls[0][0].body)).speakers.map(({ id }: { id: string }) => id)
    ).toEqual(['noa', 'kian'])

    await act(async () =>
      finishReply(
        json({
          lines: [
            { speakerId: 'noa', text: 'I saw him leave early.' },
            { speakerId: 'kian', text: 'That could still mean nothing.' },
          ],
        })
      )
    )
    expect(screen.queryByText('I saw him leave early.')).toBeNull()
    expect(await screen.findByText('I saw him leave early.')).toBeVisible()
    expect(screen.queryByText('That could still mean nothing.')).toBeNull()
    expect(thinking).toHaveTextContent('Kian')
    expect(await screen.findByText('That could still mean nothing.')).toBeVisible()
    expect(thinking).not.toBeInTheDocument()

    discussion.unmount()
    render(<BetrayalsLiveChat room={room} />)
    const savedReply = screen.getByText('I saw him leave early.').closest('article')
    expect(savedReply).toHaveTextContent('Noa')
  })

  it('leaves player-led chat available when today’s guest-led exchange is used', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      json({
        available: true,
        usage: { turnsLeft: 2, seasonLeft: 190, seasonLimit: 200, initiativeAvailable: false },
      })
    )
    render(<BetrayalsLiveChat room={{ ...tableRoom, room: 'conclave' }} />)
    await readyToChat()
    expect(screen.getByRole('button', { name: 'Hear the guests' })).toBeDisabled()
  })

  it('keeps unsent drafts with their guest while switching conversations', async () => {
    const { rerender } = render(<BetrayalsLiveChat room={privateRoom} />)
    await readyToChat()
    fireEvent.change(screen.getByRole('textbox', { name: 'Your message' }), {
      target: { value: 'Could I trust you with something?' },
    })

    rerender(
      <BetrayalsLiveChat
        room={{ ...privateRoom, scope: 'ivy', speakers: [tableRoom.speakers[1]] }}
      />
    )
    expect(screen.getByRole('textbox', { name: 'Your message' })).toHaveValue('')
    rerender(<BetrayalsLiveChat room={privateRoom} />)
    expect(screen.getByRole('textbox', { name: 'Your message' })).toHaveValue(
      'Could I trust you with something?'
    )
  })

  it('remembers private lines across reopen and across days for the same guest', async () => {
    post.mockResolvedValue(json({ lines: [{ speakerId: 'kian', text: 'I remember our pact.' }] }))
    const first = render(<BetrayalsLiveChat room={privateRoom} />)
    await readyToChat()
    await send('Will you stick with me?')

    const log = await screen.findByRole('log', { name: 'Live conversation' })
    expect(within(log).getByText('I remember our pact.')).toBeVisible()
    expect(within(log).getByText('Live')).toBeVisible()
    expect(within(log).getByText('Will you stick with me?')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Hear the guests' })).toBeNull()

    first.unmount()
    const { rerender } = render(<BetrayalsLiveChat room={{ ...privateRoom, day: 3 }} />)
    expect(screen.getByText('I remember our pact.')).toBeVisible()
    rerender(<BetrayalsLiveChat room={{ ...privateRoom, seasonId: 'other-save' }} />)
    expect(screen.queryByText('I remember our pact.')).toBeNull()
  })

  it('forgets abandoned dialogue when the player rewinds to the start of a day', async () => {
    post
      .mockResolvedValueOnce(
        json({ lines: [{ speakerId: 'kian', text: 'Our first conversation.' }] })
      )
      .mockResolvedValueOnce(json({ lines: [{ speakerId: 'kian', text: 'My future reply.' }] }))
    const { rerender } = render(<BetrayalsLiveChat room={{ ...privateRoom, day: 1 }} />)
    await readyToChat()
    await send('Hello Kian')
    await screen.findByText('Our first conversation.')

    rerender(<BetrayalsLiveChat room={privateRoom} />)
    await readyToChat()
    await send('Do you remember me?')
    await screen.findByText('My future reply.')
    expect(JSON.parse(String(post.mock.calls[1][0].body)).history).toEqual([
      { speakerId: 'player', text: 'Hello Kian' },
      { speakerId: 'kian', text: 'Our first conversation.' },
    ])

    forgetBetrayalsLiveHistorySince(privateRoom.seasonId, privateRoom.day)
    rerender(<BetrayalsLiveChat room={{ ...privateRoom, revision: 70 }} />)
    expect(await screen.findByText('Our first conversation.')).toBeVisible()
    expect(screen.queryByText('My future reply.')).toBeNull()
  })

  it('lets guests address each other in one request without a player message', async () => {
    post.mockResolvedValue(
      json({
        lines: [
          { speakerId: 'kian', text: 'Ivy, my account came from the breakfast table.' },
          { speakerId: 'ivy', text: 'Kian, that would explain the timing.' },
        ],
      })
    )
    render(<BetrayalsLiveChat room={{ ...tableRoom, room: 'conclave' }} />)
    await readyToChat()
    fireEvent.click(screen.getByRole('button', { name: 'Hear the guests' }))

    const log = await screen.findByRole('log')
    expect(
      await within(log).findByText('Kian, that would explain the timing.', {}, { timeout: 2500 })
    ).toBeVisible()
    expect(within(log).getAllByRole('article')).toHaveLength(2)
    expect(within(log).queryByText('You')).toBeNull()
    expect(post).toHaveBeenCalledTimes(1)
    expect(JSON.parse(String(post.mock.calls[0][0].body))).toMatchObject({
      room: 'conclave',
      initiative: true,
      message: '',
      history: [],
    })
  })

  it('holds a draft and reuses the turn ID after a dropped response', async () => {
    post.mockRejectedValueOnce(new Error('dropped'))
    post.mockResolvedValueOnce(json({ lines: [{ speakerId: 'kian', text: 'I heard you.' }] }))
    render(<BetrayalsLiveChat room={privateRoom} />)
    await readyToChat()
    await send('One more thing')

    expect(await screen.findByText(/Live chat is unavailable/)).toBeVisible()
    expect(screen.getByRole('textbox')).toHaveValue('One more thing')
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByText('I heard you.')).toBeVisible()
    expect(post.mock.calls[1][0].body).toBe(post.mock.calls[0][0].body)
  })

  it('drops pending lines when the room audience changes', async () => {
    let finish!: (response: Response) => void
    post.mockImplementation(() => new Promise((resolve) => (finish = resolve)))
    const { rerender } = render(<BetrayalsLiveChat room={tableRoom} />)
    await readyToChat()
    await send('What were you saying?')
    const button = screen.getByRole('button', { name: 'Send' })
    expect(button).toBeDisabled()
    fireEvent.click(button)
    expect(post).toHaveBeenCalledTimes(1)

    rerender(<BetrayalsLiveChat room={{ ...tableRoom, speakers: [tableRoom.speakers[1]] }} />)
    await act(async () => {
      finish(
        json({
          lines: [
            { speakerId: 'kian', text: 'Keep this in the room.' },
            { speakerId: 'ivy', text: 'Agreed.' },
          ],
        })
      )
    })
    expect(post.mock.calls[0][0].signal?.aborted).toBe(true)
    expect(screen.queryByText('Keep this in the room.')).toBeNull()
    expect(within(screen.getByRole('log')).queryByRole('article')).toBeNull()
  })
})
