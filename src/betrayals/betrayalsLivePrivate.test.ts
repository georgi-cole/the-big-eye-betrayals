import { describe, expect, it } from 'vitest'
import {
  buildBetrayalsLivePrivateRoom,
  recordBetrayalsLiveConnection,
} from './betrayalsLivePrivate'
import { getSocialView, relationship } from './perception'
import { restoreRun, saveRun } from './persistence'
import { commandToken, startRun, RULES_VERSION, type Run } from './run'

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
