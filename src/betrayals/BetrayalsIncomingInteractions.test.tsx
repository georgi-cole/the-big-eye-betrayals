import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { useEffect, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  BetrayalsIncomingInteractions,
  BetrayalsLiveIncomingNotice,
} from './BetrayalsIncomingInteractions'
import {
  getIncomingInteractions,
  respondToIncomingInteraction,
  type IncomingAction,
  type IncomingInteraction,
} from './incoming'
import { keepLiveHistory, type BetrayalsLiveRoom } from './betrayalsLiveClient'
import { BETRAYALS_AI_POOL } from './cast'
import { restoreRun, saveRun } from './persistence'
import { commandToken, startRun, type Run } from './run'

const offer: IncomingInteraction = {
  id: 'alliance',
  kind: 'alliance',
  speaker: { id: 'sable', name: 'Sable' },
  text: 'Would you be willing to look out for each other?',
}

const vote: IncomingInteraction = {
  id: 'vote',
  kind: 'vote-plan',
  speaker: { id: 'ren', name: 'Ren' },
  target: { id: 'opal', name: 'Opal' },
  text: 'I want to vote for Opal.',
}

describe('Betrayals incoming inbox', () => {
  beforeEach(() => {
    vi.spyOn(HTMLDialogElement.prototype, 'showModal').mockImplementation(function (
      this: HTMLDialogElement
    ) {
      this.open = true
    })
    vi.spyOn(HTMLDialogElement.prototype, 'close').mockImplementation(function (
      this: HTMLDialogElement
    ) {
      this.open = false
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    localStorage.clear()
  })

  const liveRoom = (item: IncomingInteraction): BetrayalsLiveRoom => ({
    room: 'private',
    scope: 'private:' + item.speaker.id,
    locale: 'en',
    day: 1,
    seasonId: 'live-incoming-test',
    speakers: [{ id: item.speaker.id, name: item.speaker.name, context: '' }],
    context: 'Follow up on the vote.',
  })

  it('opens the exact Live thread from the list and keeps formal decisions explicit', async () => {
    const onRespond = vi.fn()
    const onLiveReply = vi.fn()
    const fetch = vi.fn(async (_url: string, options?: RequestInit) =>
      options?.method === 'POST'
        ? Response.json({
            lines: [{ speakerId: vote.speaker.id, text: 'I heard what you said.' }],
            relationship: 'warmer',
          })
        : Response.json({ available: true })
    )
    vi.stubGlobal('fetch', fetch)
    render(
      <BetrayalsIncomingInteractions
        interactions={[offer, { ...vote, required: true }]}
        onClose={vi.fn()}
        onRespond={onRespond}
        liveRoomFor={liveRoom}
        onLiveReply={onLiveReply}
      />
    )
    const messages = within(screen.getByRole('region', { name: 'Messages' }))
    expect(messages.getByRole('button', { name: 'Agree to the plan' })).toBeVisible()
    expect(messages.getByRole('button', { name: 'Hear them out' })).toBeVisible()
    expect(messages.getByRole('button', { name: 'Decline' })).toBeVisible()
    expect(messages.getAllByRole('button')).toHaveLength(4)
    fireEvent.click(messages.getByRole('button', { name: 'Open conversation' }))
    const chat = within(screen.getByRole('region', { name: 'Live conversation' }))
    expect(chat.getByText(vote.text)).toBeVisible()
    const input = chat.getByRole('textbox', { name: 'Your message' })
    fireEvent.change(input, { target: { value: 'What did Opal do?' } })
    await waitFor(() => expect(chat.getByRole('button', { name: 'Send' })).toBeEnabled())
    fireEvent.click(chat.getByRole('button', { name: 'Send' }))
    expect(await chat.findByText('I heard what you said.')).toBeVisible()
    expect(onLiveReply).toHaveBeenCalledWith(
      expect.objectContaining({ id: vote.id }),
      expect.any(String),
      'warmer'
    )
    expect(onRespond).not.toHaveBeenCalled()
    fireEvent.click(screen.getByText('Reply to the request'))
    fireEvent.click(screen.getByRole('button', { name: 'Agree to the plan' }))
    expect(onRespond).toHaveBeenCalledWith(vote.id, 'engage')
    fireEvent.click(screen.getByRole('button', { name: 'Back to inbox' }))
    expect(screen.getByText('2 to answer')).toBeVisible()
  })

  it.each([false, true])(
    'clears a completed breakfast invitation on returning to Inbox (recovery %s)',
    async (recover) => {
      const kai = BETRAYALS_AI_POOL.find(({ id }) => id === 'kai')!
      const cast = [kai, ...BETRAYALS_AI_POOL.filter(({ id }) => id !== kai.id).slice(0, 23)]
      const run: Run = {
        ...startRun(
          { id: 'human', name: 'Georgi' },
          cast,
          { realityMode: 'off' },
          { id: 'kai-live-breakfast', publicSeed: 12, roleSeed: 22 }
        ),
        phase: 'dawn',
        castleMoments: [{ day: 1, scene: 'fresh-place', contactId: 'kai' }],
      }
      const invite = getIncomingInteractions(run).find(({ kind }) => kind === 'castle-moment')!
      expect(invite.text).toContain('Everyone made it down')
      let latest = run
      if (recover)
        keepLiveHistory(
          liveRoom(invite),
          [],
          [
            { speakerId: 'kai', text: invite.text },
            { speakerId: 'player', text: 'Have a seat.' },
            { speakerId: 'kai', text: 'Thanks for making room.' },
          ]
        )
      vi.stubGlobal(
        'fetch',
        vi.fn(async (_url: string, options?: RequestInit) =>
          options?.method === 'POST'
            ? Response.json({ lines: [{ speakerId: 'kai', text: 'Thanks for making room.' }] })
            : Response.json({ available: true })
        )
      )
      function Inbox() {
        const [active, setActive] = useState(run)
        useEffect(() => {
          latest = active
        }, [active])
        function respond(id: string, answer: IncomingAction) {
          setActive((current) =>
            respondToIncomingInteraction(current, commandToken(current), id, answer)
          )
        }
        return (
          <BetrayalsIncomingInteractions
            interactions={getIncomingInteractions(active).filter(({ id }) => id === invite.id)}
            onClose={vi.fn()}
            onRespond={respond}
            liveRoomFor={liveRoom}
            onLiveReply={(interaction) => respond(interaction.id, 'live-reply')}
          />
        )
      }
      render(<Inbox />)
      if (!recover) {
        fireEvent.click(screen.getByRole('button', { name: 'Open conversation' }))
        const chat = within(screen.getByRole('region', { name: 'Live conversation' }))
        fireEvent.change(chat.getByRole('textbox', { name: 'Your message' }), {
          target: { value: 'Have a seat.' },
        })
        await waitFor(() => expect(chat.getByRole('button', { name: 'Send' })).toBeEnabled())
        fireEvent.click(chat.getByRole('button', { name: 'Send' }))
        await chat.findByText('Thanks for making room.')
        fireEvent.click(screen.getByRole('button', { name: 'Back to inbox' }))
      }
      expect(await screen.findByText('All caught up')).toBeVisible()
      expect(screen.queryByRole('button', { name: 'Open conversation' })).toBeNull()
      expect(latest.social).toEqual(run.social)
      expect(latest.socialWallets).toEqual(run.socialWallets)
      saveRun(localStorage, 'kai-test', latest)
      expect(restoreRun(localStorage, 'kai-test')).toMatchObject({
        status: 'ready',
        run: { castleMoments: [{ response: { result: 'live' } }] },
      })
    }
  )

  it('files a Live vote-plan reply in History and accepts the plan only on confirmation', () => {
    const run: Run = {
      ...startRun(
        { id: 'human', name: 'Georgi' },
        BETRAYALS_AI_POOL,
        { realityMode: 'tv' },
        { id: 'live-vote-test', publicSeed: 12, roleSeed: 22 }
      ),
      phase: 'social',
    }
    const plan = getIncomingInteractions(run).find(({ kind }) => kind === 'vote-plan')
    if (!plan) throw new Error('Expected a vote-plan invitation')
    const discussed = respondToIncomingInteraction(run, commandToken(run), plan.id, 'live-reply')
    expect(discussed.social).toEqual(run.social)
    expect(
      respondToIncomingInteraction(discussed, commandToken(discussed), plan.id, 'live-reply')
    ).toBe(discussed)
    saveRun(localStorage, 'live-vote-test', discussed)
    const saved = restoreRun(localStorage, 'live-vote-test')
    if (saved.status !== 'ready') throw new Error('Expected the vote-plan receipt to restore')
    const savedPlan = getIncomingInteractions(saved.run).find(({ id }) => id === plan.id)
    expect(savedPlan).toMatchObject({ response: 'discussed-live' })

    const onRespond = vi.fn()
    render(
      <BetrayalsIncomingInteractions
        interactions={savedPlan ? [savedPlan] : []}
        onClose={vi.fn()}
        onRespond={onRespond}
        liveRoomFor={liveRoom}
      />
    )
    expect(screen.getByText('All caught up')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Open conversation' })).toBeNull()
    fireEvent.click(screen.getByText(/History/))
    fireEvent.click(screen.getByRole('button', { name: 'Agree to the plan' }))
    expect(onRespond).toHaveBeenCalledWith(plan.id, 'engage')
    const agreed = respondToIncomingInteraction(
      saved.run,
      commandToken(saved.run),
      plan.id,
      'engage'
    )
    expect(agreed.incomingResponses?.[plan.id]).toBe('engage')
    expect(agreed.social.at(-1)).toMatchObject({
      kind: 'vote-plan',
      accepted: true,
      actorId: plan.speaker.id,
      suspectId: plan.target?.id,
    })
  })

  it('recovers a Night Shield conversation, saves it as answered, and keeps disclosure explicit', () => {
    const initial = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'live-shield-question', publicSeed: 12, roleSeed: 22 }
    )
    const run: Run = {
      ...initial,
      phase: 'shield-deals',
      private: { ...initial.private, nightShieldIds: [initial.seats[1].id] },
    }
    const question = getIncomingInteractions(run).find(({ kind }) => kind === 'shield-question')
    if (!question) throw new Error('Expected a Night Shield question')
    keepLiveHistory(
      liveRoom(question),
      [],
      [
        { speakerId: question.speaker.id, text: question.text },
        { speakerId: 'player', text: 'No, do you?' },
        { speakerId: question.speaker.id, text: 'I do not.' },
      ]
    )
    let updated = run
    function Inbox() {
      const [active, setActive] = useState(run)
      useEffect(() => {
        updated = active
      }, [active])
      return (
        <BetrayalsIncomingInteractions
          interactions={getIncomingInteractions(active)}
          onClose={vi.fn()}
          onRespond={(id, action) =>
            setActive((current) =>
              respondToIncomingInteraction(current, commandToken(current), id, action)
            )
          }
          liveRoomFor={liveRoom}
        />
      )
    }
    render(<Inbox />)
    expect(screen.getByText('All caught up')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Open conversation' })).toBeNull()
    expect(updated.incomingResponses?.[question.id]).toBe('discussed-live')
    expect(updated.social).toEqual(run.social)
    saveRun(localStorage, 'live-shield-test', updated)
    expect(restoreRun(localStorage, 'live-shield-test')).toMatchObject({
      status: 'ready',
      run: { incomingResponses: { [question.id]: 'discussed-live' } },
    })

    fireEvent.click(screen.getByText(/History/))
    fireEvent.click(screen.getByRole('button', { name: 'Say I have none' }))
    expect(updated.incomingResponses?.[question.id]).toBe('listen')
    expect(updated.social.at(-1)).toMatchObject({
      kind: 'ask-shield',
      actorId: question.speaker.id,
      recipientId: run.humanId,
      shieldReply: 'none',
    })
  })

  it('shows the same four reply options in the popup when the private room is available', async () => {
    const actions = { onOpenLive: vi.fn(), onRespond: vi.fn(), onLater: vi.fn() }
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ available: false, reason: 'key-required' }))
      .mockResolvedValueOnce(Response.json({ available: true }))
    vi.stubGlobal('fetch', fetch)
    const { rerender } = render(
      <BetrayalsLiveIncomingNotice
        interaction={vote}
        room={liveRoom(vote)}
        hasRealityMode
        {...actions}
      />
    )
    await waitFor(() => expect(fetch).toHaveBeenCalledOnce())
    expect(screen.queryByRole('button', { name: 'Open conversation' })).toBeNull()
    rerender(
      <BetrayalsLiveIncomingNotice
        interaction={vote}
        room={{ ...liveRoom(vote), day: 2 }}
        hasRealityMode
        {...actions}
      />
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Open conversation' }))
    expect(actions.onOpenLive).toHaveBeenCalledOnce()
    const notice = within(screen.getByRole('region', { name: 'Incoming message' }))
    const { getByRole, getAllByRole } = notice
    expect(getAllByRole('button').filter((button) => button.ariaLabel !== 'Later')).toHaveLength(4)
    fireEvent.click(getByRole('button', { name: 'Hear them out' }))
    expect(actions.onRespond).toHaveBeenCalledWith('listen')
    fireEvent.click(getByRole('button', { name: 'Later' }))
    expect(actions.onLater).toHaveBeenCalledOnce()
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it.each([
    ['shield', 'Say I have none', 'listen'],
    ['last-pour', 'Share a drink', 'rapport'],
    ['courtyard-lap', 'Take a lap together', 'rapport'],
  ] as const)(
    'resolves a %s quick reply through the game without a Live request',
    (scene, label, action) => {
      const initial = startRun(
        { id: 'human', name: 'Georgi' },
        BETRAYALS_AI_POOL,
        { realityMode: 'off' },
        { id: 'quick-incoming-' + scene, publicSeed: 12, roleSeed: 22 }
      )
      const run: Run = {
        ...initial,
        phase: scene === 'shield' ? 'shield-deals' : scene === 'last-pour' ? 'cocktail' : 'social',
        private: { ...initial.private, nightShieldIds: [initial.seats[1].id] },
        lastTable:
          scene === 'last-pour'
            ? {
                blind: false,
                banishedId: initial.seats[3].id,
                tiedByDraw: false,
                tally: { [initial.seats[3].id]: 1 },
              }
            : undefined,
        castleMoments:
          scene === 'shield'
            ? undefined
            : [
                {
                  day: initial.day,
                  scene,
                  contactId: initial.seats[1].id,
                  subjectId: initial.seats[2].id,
                },
              ],
      }
      const interaction = getIncomingInteractions(run).find(
        ({ kind }) => kind === (scene === 'shield' ? 'shield-question' : 'castle-moment')
      )
      if (!interaction) throw new Error('Expected the quick reply invitation')

      const fetch = vi.fn()
      vi.stubGlobal('fetch', fetch)
      let updated = run
      const { rerender } = render(
        <BetrayalsIncomingInteractions
          interactions={[interaction]}
          onClose={vi.fn()}
          onRespond={(id, choice) => {
            expect(choice).toBe(action)
            updated = respondToIncomingInteraction(updated, commandToken(updated), id, choice)
          }}
          liveRoomFor={liveRoom}
        />
      )
      const card = within(screen.getByRole('listitem'))
      expect(card.getByRole('button', { name: 'Open conversation' })).toBeVisible()
      expect(card.getAllByRole('button')).toHaveLength(4)
      fireEvent.click(card.getByRole('button', { name: new RegExp('^' + label) }))
      expect(fetch).not.toHaveBeenCalled()
      const answered = getIncomingInteractions(updated).find(({ id }) => id === interaction.id)
      expect(answered?.response).toBe(scene === 'shield' ? 'listen' : 'engage')
      rerender(
        <BetrayalsIncomingInteractions
          interactions={answered ? [answered] : []}
          onClose={vi.fn()}
          onRespond={vi.fn()}
          liveRoomFor={liveRoom}
        />
      )
      expect(screen.getByText('All caught up')).toBeVisible()
    }
  )

  it('shows separate alliance decisions and messages with the original inbox chrome', () => {
    const onMove = vi.fn()
    function Inbox() {
      const [items, setItems] = useState([offer, vote])
      return (
        <BetrayalsIncomingInteractions
          interactions={items}
          onClose={() => {}}
          onRespond={(id, response) => {
            onMove(id, response)
            if (response !== 'engage' && response !== 'listen' && response !== 'dismiss') return
            setItems((current) =>
              current.map((item) => (item.id === id ? { ...item, response } : item))
            )
          }}
        />
      )
    }

    render(<Inbox />)
    const inbox = within(screen.getByRole('dialog', { name: 'Incoming interactions' }))
    expect(inbox.getByTestId('incoming-icon-inbox')).toBeInTheDocument()
    expect(inbox.getByText('2 to answer')).toBeVisible()
    const alliances = within(
      inbox.getByRole('region', { name: 'Alliance proposals and decisions' })
    )
    expect(alliances.getByRole('button', { name: 'Work together' })).toBeVisible()
    const messages = within(inbox.getByRole('region', { name: 'Messages' }))
    fireEvent.click(messages.getByRole('button', { name: 'Hear them out' }))
    expect(onMove).toHaveBeenCalledWith(vote.id, 'listen')
    expect(messages.getByText('Ren shared their suspicion of Opal.')).toBeVisible()
    expect(messages.queryByRole('button', { name: 'Agree to the plan' })).toBeNull()
    expect(inbox.getByText('1 to answer')).toBeVisible()
  })

  it('lets a role request record a conditional promise or leave it open to consideration', () => {
    const interaction: IncomingInteraction = {
      id: '4:castle-role-request:sable:illusionist-redirect',
      kind: 'castle-role-request',
      speaker: offer.speaker,
      text: 'Would you consider using your redirect tonight?',
      roleRequest: {
        id: 'illusionist-redirect',
        title: 'Discuss redirecting the letter',
        description: 'The castle chooses a different recipient.',
        message: 'Would you consider using your redirect tonight?',
        promise: true,
      },
    }
    const props = { onRespond: vi.fn(), onClose: vi.fn() }
    const { rerender } = render(
      <BetrayalsIncomingInteractions interactions={[interaction]} {...props} />
    )
    expect(screen.getByText('Castle Role request')).toBeVisible()
    expect(screen.queryByText('Reply required')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: "I'll keep it in mind" }))
    expect(props.onRespond).toHaveBeenLastCalledWith(interaction.id, 'listen')
    fireEvent.click(screen.getByRole('button', { name: 'Decline request' }))
    expect(props.onRespond).toHaveBeenLastCalledWith(interaction.id, 'dismiss')
    fireEvent.click(screen.getByRole('button', { name: 'Make the promise' }))
    expect(props.onRespond).toHaveBeenLastCalledWith(interaction.id, 'engage')
    rerender(
      <BetrayalsIncomingInteractions
        interactions={[{ ...interaction, response: 'engage', roleRequestReply: 'promise' }]}
        {...props}
      />
    )
    expect(screen.getByText('You made a conditional promise to Sable.')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Make the promise' })).toBeNull()
  })

  it('places earlier replies in expandable history and exposes the original back control', () => {
    const onClose = vi.fn()
    const onRespond = vi.fn()
    render(
      <BetrayalsIncomingInteractions
        interactions={[{ ...offer, response: 'dismiss' }]}
        onClose={onClose}
        onRespond={onRespond}
      />
    )
    expect(screen.getByText('All caught up')).toBeVisible()
    fireEvent.click(screen.getByText('History · 1'))
    expect(screen.getByText('You let Sable go.')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Close inbox' }))
    expect(onClose).toHaveBeenCalledOnce()
    expect(onRespond).not.toHaveBeenCalled()
  })

  it('lets a fellow Betrayer choose one of four replies and keeps the exchange in the Inbox', () => {
    const challenge: IncomingInteraction = {
      id: 'mimi',
      kind: 'table-aftermath',
      speaker: { id: 'mimi', name: 'Mimi' },
      text: 'I need to know why you put my name down.',
      confrontation: {},
    }
    const props = { onRespond: vi.fn(), onClose: vi.fn() }
    const { rerender } = render(
      <BetrayalsIncomingInteractions interactions={[challenge]} {...props} />
    )
    const message = within(screen.getByRole('region', { name: 'Messages' }))
    expect(message.getAllByRole('button').map((button) => button.textContent)).toEqual([
      'Apologize',
      'Say it was cover',
      'Offer a truce',
      'Say you’re coming for them',
    ])
    fireEvent.click(message.getByRole('button', { name: 'Say it was cover' }))
    expect(props.onRespond).toHaveBeenCalledWith(challenge.id, 'claim-cover')
    rerender(
      <BetrayalsIncomingInteractions
        interactions={[
          {
            ...challenge,
            response: 'engage',
            confrontation: { reply: { choice: 'claim-cover', outcome: 'pretended' } },
          },
        ]}
        {...props}
      />
    )
    expect(
      message.getByText('They were watching us. I needed them to see me go against you.')
    ).toBeVisible()
    expect(
      message.getByText('All right. I can work with that. Let’s see how you handle the next vote.')
    ).toBeVisible()
    expect(message.queryByRole('button')).toBeNull()
  })

  it('lets known teammates hear a voting plan without treating it as a suspicion', () => {
    const coordinatedVote = { ...vote, coordinatedVote: true }
    const props = { onRespond: vi.fn(), onClose: vi.fn() }
    const { rerender } = render(
      <BetrayalsIncomingInteractions interactions={[coordinatedVote]} {...props} />
    )
    fireEvent.click(screen.getByRole('button', { name: 'Hear the plan' }))
    expect(props.onRespond).toHaveBeenCalledWith(vote.id, 'listen')
    rerender(
      <BetrayalsIncomingInteractions
        interactions={[{ ...coordinatedVote, response: 'listen' }]}
        {...props}
      />
    )
    expect(
      screen.getByText('You heard Ren’s plan for shifting the vote toward Opal.')
    ).toBeVisible()
  })

  it('shows numeric costs with matching resource symbols and places Intel by the message heading or outcome', () => {
    const onOpenIntel = vi.fn()
    const moment: IncomingInteraction = {
      id: 'castle',
      kind: 'castle-moment',
      speaker: offer.speaker,
      text: 'Someone was in the library.',
      castleMoment: {
        id: 'castle',
        required: false,
        guestId: offer.speaker.id,
        title: 'Over cocktails',
        opening: 'Someone was in the library.',
        options: [
          {
            action: 'ask-about',
            label: 'Ask who was there',
            cost: { energy: 1, influence: 2, info: 0 },
            shortfall: 'influence',
          },
        ],
        callback: undefined,
        personalDetail: undefined,
        callbackGuestId: undefined,
        reportGuestId: undefined,
        reportText: undefined,
        response: undefined,
      },
    }
    const props = { onClose: vi.fn(), onRespond: vi.fn(), onOpenIntel }
    const pending = {
      ...moment,
      castleMoment: { ...moment.castleMoment!, callbackGuestId: 'sable' },
    }
    const { rerender } = render(
      <BetrayalsIncomingInteractions interactions={[pending]} {...props} />
    )
    const pendingIntel = screen.getByRole('button', { name: /^Open Intel$/ })
    expect(pendingIntel.closest('.betrayals-inbox__card-heading')).toHaveTextContent('Sable')
    expect(screen.getByRole('button', { name: 'Pass' })).toBeVisible()
    fireEvent.click(pendingIntel)
    expect(onOpenIntel).toHaveBeenLastCalledWith('sable')
    const replyButton = screen.getByRole('button', { name: /^Ask who was there/ })
    const reply = within(replyButton)
    expect(reply.getByRole('img', { name: '1 Energy' })).toHaveTextContent('⚡ 1')
    expect(reply.getByRole('img', { name: '2 Influence' })).toHaveTextContent('🗣️ 2')
    expect(reply.queryByText(/Requires/)).not.toBeInTheDocument()
    fireEvent.click(replyButton)
    const shortageDialog = screen.getByRole('dialog', { name: 'Not enough Influence' })
    const shortage = within(shortageDialog)
    expect(shortage.getByText('This reply costs 2 Influence.')).toBeVisible()
    expect(shortageDialog).toHaveAccessibleDescription(
      'This reply costs 2 Influence. In Social, pick a guest and try a friendly action like Build trust to earn Influence.'
    )
    expect(shortage.queryByRole('button', { name: /Watch ad/ })).not.toBeInTheDocument()
    expect(props.onRespond).not.toHaveBeenCalled()
    fireEvent.click(shortage.getByRole('button', { name: 'Back to Inbox' }))
    expect(reply.getByTitle('Unlock Reality Mode')).toBeInTheDocument()
    rerender(<BetrayalsIncomingInteractions interactions={[moment]} hasRealityMode {...props} />)
    expect(screen.queryByTitle('Unlock Reality Mode')).not.toBeInTheDocument()
    rerender(
      <BetrayalsIncomingInteractions
        interactions={[
          {
            ...moment,
            response: 'engage',
            castleMoment: {
              ...moment.castleMoment!,
              options: [],
              response: 'observed',
              reportGuestId: 'opal',
              callbackGuestId: 'sable',
            },
          },
        ]}
        {...props}
      />
    )
    fireEvent.click(screen.getByText('History · 1'))
    expect(screen.queryByText(/Resolved/)).not.toBeInTheDocument()
    const intel = screen.getByRole('button', { name: 'Open in Intel' })
    expect(within(intel).getByTitle('Unlock My Pulse')).toBeInTheDocument()
    expect(intel.parentElement?.parentElement).toHaveTextContent('Your sighting is in Intel.')
    fireEvent.click(intel)
    expect(onOpenIntel).toHaveBeenCalledWith('opal')
    const followUp = screen.getByRole('button', { name: 'Continue in Intel' })
    expect(followUp.closest('.inbox-item__feedback')).toBe(intel.closest('.inbox-item__feedback'))
    fireEvent.click(followUp)
    expect(onOpenIntel).toHaveBeenLastCalledWith('sable')
  })
})
