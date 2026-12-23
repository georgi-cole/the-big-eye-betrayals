import { describe, expect, it, vi } from 'vitest'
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
