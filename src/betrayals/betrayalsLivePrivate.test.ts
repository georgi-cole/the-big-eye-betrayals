import { describe, expect, it, vi } from 'vitest'
import { answerBetrayalsLiveDecision } from './betrayalsLiveDecisions'
import { BETRAYALS_AI_POOL } from './cast'
import { castleLiveVoice } from './castleLiveCharacter'
import {
  buildBetrayalsLivePrivateRoom,
  recordBetrayalsLiveConnection,
} from './betrayalsLivePrivate'
import { getSocialView, relationship } from './perception'
import { restoreRun, saveRun } from './persistence'
import { commandToken, startRun, RULES_VERSION, type Run } from './run'
import { rechargeLiveSocialEnergy, socialWalletFor } from './socialResources'

const run: Run = {
  edition: 'betrayals',
  version: RULES_VERSION,
  id: 'private-test',
  revision: 1,
  phase: 'social',
  day: 2,
  humanId: 'player',
  options: { realityMode: 'off' },
  seats: [
    { id: 'player', name: 'Georgi' },
    { id: 'finn', name: 'Finn' },
    { id: 'rae', name: 'Rae' },
    { id: 'nova', name: 'Nova' },
    { id: 'ivy', name: 'Ivy', exit: { cause: 'night', day: 1 } },
  ],
  private: { betrayers: ['finn', 'rae'], nightShieldIds: ['finn'] },
  immunityId: 'nova',
  publicSeed: 11,
  pot: 0,
  social: [
    {
      actorId: 'finn',
      recipientId: 'rae',
      day: 2,
      kind: 'vote-plan',
      suspectId: 'player',
      accepted: true,
    },
    { actorId: 'finn', recipientId: 'player', day: 1, kind: 'alliance', accepted: true },
    {
      actorId: 'player',
      recipientId: 'finn',
      day: 2,
      kind: 'vote-plan',
      suspectId: 'rae',
      accepted: true,
    },
  ],
}

describe('Betrayals Live private rooms', () => {
  it('grounds immediate results across room revisions and never names a private Safety winner', () => {
    const reply = (active: Run, message: string) =>
      answerBetrayalsLiveDecision(
        buildBetrayalsLivePrivateRoom(active, 'finn', 'en')!,
        [],
        message,
        'finn'
      )?.text
    expect(reply({ ...run, immunityId: undefined }, 'Who just won?')).toBe(
      'There is no announced Immunity winner yet today.'
    )
    const immune = { ...run, immunityId: 'rae' }
    expect(reply(immune, 'Who just won?')).toContain('Rae won Full Immunity.')
    expect(reply(immune, 'Who won Immunity?')).toContain('Our pact was about Rae.')
    const safety: Run = {
      ...immune,
      phase: 'shield-deals',
      private: {
        ...immune.private,
        nightShieldIds: ['nova', 'finn'],
        safetyStandings: {
          day: run.day,
          rewardedReveal: true,
          rows: [
            { contestantId: 'nova', score: 9 },
            { contestantId: 'finn', score: 8 },
          ],
        },
      },
    }
    expect(reply(safety, 'Who just won?')).toBe('Safety is over. The winners were kept private.')
    const announced: Run = {
      ...safety,
      private: {
        ...safety.private,
        safetyStandings: { ...safety.private.safetyStandings!, publicResults: true },
      },
    }
    expect(reply(announced, 'Who just won?')).toBe(
      'At Safety, Night Shields went to Nova and Finn.'
    )
    expect(reply(announced, 'Who won Immunity?')).toContain('Rae won Full Immunity.')
  })

  it('answers Dawn and public banishment without disclosing a hidden cause or blind allegiance', () => {
    const active: Run = { ...run, lastDawn: { day: run.day, eliminatedId: 'ivy' } }
    const reply = (source: Run, message: string) =>
      answerBetrayalsLiveDecision(
        buildBetrayalsLivePrivateRoom(source, 'finn', 'en')!,
        [],
        message,
        'finn'
      )?.text
    expect(reply(active, 'Who was murdered last night?')).toBe('Ivy did not return at Dawn.')
    const banished: Run = {
      ...run,
      seats: run.seats.map((seat) =>
        seat.id === 'ivy'
          ? { ...seat, exit: { cause: 'banished', day: 1, revealedRole: 'loyal' } }
          : seat
      ),
      lastTable: { banishedId: 'ivy', tally: { ivy: 2 }, tiedByDraw: false, blind: true },
    }
    expect(reply(banished, 'Who was banished?')).toBe('On Day 1, Ivy was banished.')
    expect(
      reply(
        { ...banished, lastTable: { ...banished.lastTable!, blind: false } },
        'Who was banished?'
      )
    ).toContain('revealed as a Loyal')
  })

  it('gives every castle guest an individual voice in each supported language', () => {
    for (const locale of ['en', 'bg', 'fr'] as const) {
      const voices = BETRAYALS_AI_POOL.map(({ id }) => castleLiveVoice(id, locale))
      expect(voices.every(Boolean)).toBe(true)
      expect(new Set(voices).size).toBe(BETRAYALS_AI_POOL.length)
      expect(buildBetrayalsLivePrivateRoom(run, 'finn', locale)?.speakers[0].context).toContain(
        castleLiveVoice('finn', locale)
      )
    }
  })
  it('grounds the guest in shared memories and public state without exposing unseen commitments or roles', () => {
    const room = buildBetrayalsLivePrivateRoom(run, 'finn', 'en')
    expect(room).toMatchObject({ seasonId: run.id, day: 2, room: 'private', scope: 'private:finn' })
    expect(room?.speakers).toEqual([
      { id: 'finn', name: 'Finn', context: expect.stringContaining('Finnish coast') },
    ])
    expect(room?.context).toContain('Nova has Full Immunity')
    expect(room?.context).toContain('active personal pact')
    expect(room?.context).toContain('formal vote pact concerning Rae')
    expect(room?.context).not.toContain('formal vote pact concerning Georgi')
    expect(room?.context).not.toContain('Ivy')
    expect(room?.context).not.toContain('Conclave')
    expect(room?.context).not.toContain('betrayer')
  })

  it('only compares an accepted pact against a publicly revealed vote', () => {
    const shared = {
      ...run.social.at(-1)!,
      day: 1,
      pledgeResult: { actor: true, recipient: false },
    }
    const lastTable = {
      banishedId: 'ivy',
      blind: false,
      tally: { ivy: 2, rae: 1 },
      tiedByDraw: false,
      revealedBallots: [{ voterId: 'finn', targetId: 'ivy' }],
    }
    const active: Run = {
      ...run,
      lastTable,
      seats: run.seats.map((guest) =>
        guest.id === 'ivy'
          ? { ...guest, exit: { cause: 'banished', day: 1, revealedRole: 'loyal' } }
          : guest
      ),
      social: [...run.social.slice(0, -1), shared],
    }
    const room = buildBetrayalsLivePrivateRoom(active, 'finn', 'en')
    expect(room?.context).toContain('Finn broke the shared vote pact about Rae')
    expect(buildBetrayalsLivePrivateRoom(active, 'nova', 'en')?.context).not.toContain(
      'broke the shared vote pact'
    )
    expect(
      buildBetrayalsLivePrivateRoom(
        {
          ...active,
          lastTable: { ...lastTable, blind: true },
        },
        'finn',
        'en'
      )?.context
    ).not.toContain('broke the shared vote pact')
  })

  it('uses the latest accepted pact and checks that its target is still eligible', () => {
    const reply = (active: Run) =>
      answerBetrayalsLiveDecision(
        buildBetrayalsLivePrivateRoom(active, 'finn', 'en')!,
        [],
        'Are we still voting for Rae?',
        'finn'
      )?.text
    const pact = run.social.at(-1)!
    const revised: Run = {
      ...run,
      immunityId: undefined,
      social: [
        ...run.social,
        { ...pact, suspectId: 'nova', witnessReportId: 'intel:1' },
        { ...pact, accepted: false },
      ],
    }
    expect(reply(run)).toBe('Our vote pact is for Rae. The ballot is still ahead.')
    expect(reply(revised)).toBe('We agreed to vote for Nova if the witness speaks.')
    const immune = { ...revised, immunityId: 'nova' }
    expect(reply(immune)).toBe('Our pact was about Nova. They have Full Immunity now.')
    expect(buildBetrayalsLivePrivateRoom(immune, 'finn', 'en')?.context).not.toContain(
      'It only applies if the witness speaks.'
    )
    expect(
      reply({
        ...revised,
        seats: run.seats.map((seat) =>
          seat.id === 'nova' ? { ...seat, exit: { cause: 'night', day: run.day } } : seat
        ),
      })
    ).toBe('Our pact was about Nova. They can’t be on the ballot now.')
    expect(reply({ ...run, phase: 'cocktail' })).toBe(
      'There’s no Round Table vote for us to plan right now.'
    )
  })

  it('uses public Safety awards and firsthand handoffs without reading private shield ownership', () => {
    const active: Run = {
      ...run,
      phase: 'shield-deals',
      private: {
        ...run.private,
        nightShieldIds: ['player', 'rae'],
        safetyStandings: {
          day: run.day,
          publicResults: true,
          rows: [
            { contestantId: 'finn', score: 2 },
            { contestantId: 'nova', score: 1 },
          ],
        },
      },
      social: [
        ...run.social,
        { day: run.day, kind: 'shield-gift', actorId: 'finn', recipientId: 'player' },
        { day: run.day, kind: 'shield-gift', actorId: 'nova', recipientId: 'rae' },
      ],
    }
    const reply = (guestId: string, message: string, source = active) =>
      answerBetrayalsLiveDecision(
        buildBetrayalsLivePrivateRoom(source, guestId, 'en')!,
        [],
        message,
        guestId
      )?.text

    expect(reply('finn', 'Who won the Night Shields?')).toBe(
      'At Safety, Night Shields went to Finn and Nova.'
    )
    expect(reply('rae', 'Who has a Night Shield now?')).toBe(
      'At Safety, Night Shields went to Finn and Nova. Shield handoffs can happen in private. Current holders aren’t announced.'
    )
    expect(reply('finn', 'Do you still have a Night Shield?')).toBe(
      'I handed you a Night Shield earlier. That’s the handoff I can confirm.'
    )
    expect(reply('rae', 'Do you have a Night Shield?')).toBe('I’m keeping that to myself.')
    const newOwners = { ...active, private: { ...active.private, nightShieldIds: ['finn'] } }
    expect(reply('rae', 'Who has a Night Shield now?', newOwners)).toBe(
      reply('rae', 'Who has a Night Shield now?')
    )
    expect(reply('nova', 'Do you have a Night Shield?')).toBe('I’m keeping that to myself.')
  })

  it('uses temporary ad Energy first, expires the remainder and bills a neutral reply once', () => {
    vi.useFakeTimers()
    try {
      vi.setSystemTime(new Date('2026-12-23T23:59:00Z'))
      const initialEnergy = socialWalletFor(run, run.humanId).energy
      const boosted = rechargeLiveSocialEnergy(run, true)
      expect(socialWalletFor(boosted, run.humanId).energy).toBe(initialEnergy + 3)
      const reply = recordBetrayalsLiveConnection(
        boosted,
        commandToken(boosted),
        'finn',
        'paid-reply',
        'unchanged',
        1
      )
      expect(reply.social).toBe(run.social)
      expect(socialWalletFor(reply, run.humanId).energy).toBe(initialEnergy + 2)
      expect(
        recordBetrayalsLiveConnection(
          reply,
          commandToken(reply),
          'finn',
          'paid-reply',
          'unchanged',
          1
        )
      ).toBe(reply)
      vi.setSystemTime(new Date('2026-12-24T00:00:00Z'))
      expect(socialWalletFor(reply, run.humanId).energy).toBe(initialEnergy)
    } finally {
      vi.useRealTimers()
    }
  })

  it('rejects closed phases and missing, eliminated or self contacts', () => {
    expect(buildBetrayalsLivePrivateRoom({ ...run, phase: 'round-table' }, 'finn', 'en')).toBeNull()
    expect(buildBetrayalsLivePrivateRoom(run, 'absent', 'en')).toBeNull()
    expect(buildBetrayalsLivePrivateRoom(run, 'ivy', 'en')).toBeNull()
    expect(buildBetrayalsLivePrivateRoom(run, 'player', 'en')).toBeNull()
  })

  it('saves bounded trust changes and ignores duplicate or stale replies', () => {
    const initial = {
      ...startRun(
        { id: 'human', name: 'Georgi' },
        Array.from({ length: 24 }, (_, index) => ({
          id: 'guest-' + index,
          name: 'Guest ' + index,
        })),
        { realityMode: 'off' },
        { id: 'test-live-connection', publicSeed: 28, roleSeed: 42 }
      ),
      phase: 'social' as const,
    }
    const guest = initial.seats[1].id
    const bond = (active: Run) =>
      relationship(getSocialView(active, active.humanId), active.humanId, guest).bond
    const update = (active: Run, requestId: string, outcome: unknown) =>
      recordBetrayalsLiveConnection(active, commandToken(active), guest, requestId, outcome)

    const warm = update(initial, 'reply-one', 'warmer')
    const scripted = relationship(
      [{ ...warm.social.at(-1)!, kind: 'rapport', liveConnection: undefined }],
      initial.humanId,
      guest
    )
    expect(bond(warm)).toBeCloseTo(scripted.bond)
    expect(bond(update(initial, 'hostile-reply', 'strained'))).toBeCloseTo(-scripted.bond)
    expect(update(warm, 'reply-one', 'warmer')).toBe(warm)
    expect(update(warm, 'reply-two', 'unchanged')).toBe(warm)
    expect(
      recordBetrayalsLiveConnection(warm, commandToken(initial), guest, 'stale-reply', 'strained')
    ).toBe(warm)
    const mixed = update(warm, 'reply-two', 'strained')
    expect(bond(mixed)).toBeCloseTo(0)
    expect(update(mixed, 'reply-three', 'warmer')).toBe(mixed)
    expect(mixed.socialWallets).toEqual(initial.socialWallets)

    const data = new Map<string, string>()
    const storage = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => data.set(key, value),
    }
    saveRun(storage, 'profile', mixed)
    const restored = restoreRun(storage, 'profile')
    expect(restored.status).toBe('ready')
    if (restored.status !== 'ready') throw new Error('Expected the Live save to restore')
    expect(bond(restored.run)).toBeCloseTo(0)
  })
})
