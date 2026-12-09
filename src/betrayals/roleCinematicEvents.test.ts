import { describe, expect, it } from 'vitest'
import type { CastleRoleCard } from './castleRoles'
import { resolveNightCastleRole, revealDawn } from './night'
import { roleCinematicsAfter } from './roleCinematicEvents'
import { commandToken, startRun, type Run } from './run'

const human = { id: 'human', name: 'Player' }
const guests = Array.from({ length: 24 }, (_, index) => ({
  id: 'guest-' + index,
  name: 'Guest ' + index,
}))
const [actor, target, ally, rival, loyal] = guests.map(({ id }) => id)

function season(phase: Run['phase'], day = 4): Run {
  const started = startRun(
    human,
    guests,
    { realityMode: 'off', castleRoles: true },
    { id: 'role-film-test', publicSeed: 45, roleSeed: 52 }
  )
  return {
    ...started,
    phase,
    day,
    private: {
      ...started.private,
      betrayers: [actor, ally, rival],
      castleRoles: [],
      hiddenBetrayerIds: undefined,
    },
  }
}

function withRoles(run: Run, ...castleRoles: CastleRoleCard[]): Run {
  return { ...run, private: { ...run.private, castleRoles } }
}

describe('role cinematics after a castle action', () => {
  it('plays the Good Witch film once after the sleeping spell succeeds', () => {
    const night = withRoles(season('night'), {
      guestId: human.id,
      roleId: 'good-witch',
      status: 'ready',
    })
    const declined = resolveNightCastleRole(night, commandToken(night))
    expect(roleCinematicsAfter(night, declined)).toEqual([])

    const asleep = resolveNightCastleRole(night, commandToken(night), true)
    expect(asleep.private.pendingNight?.castleEffect?.kind).toBe('good-witch')
    expect(roleCinematicsAfter(night, asleep)).toEqual(['good-witch'])
    expect(roleCinematicsAfter(asleep, { ...asleep, revision: asleep.revision + 1 })).toEqual([])
    expect(roleCinematicsAfter(asleep, { ...asleep, phase: 'dawn', day: asleep.day + 1 })).toEqual(
      []
    )
  })

  it('shows an AI sleeping spell or a cancelled Round Table when the outcome is public', () => {
    const night = season('night')
    const asleep: Run = {
      ...night,
      phase: 'night-resolved',
      private: {
        ...night.private,
        pendingNight: { targetId: null, blocked: false, castleEffect: { kind: 'good-witch' } },
      },
    }
    expect(roleCinematicsAfter(night, asleep)).toEqual(['good-witch'])

    const table = season('round-table')
    const cancelled = withRoles(
      { ...table, phase: 'cocktail' },
      {
        guestId: actor,
        roleId: 'bad-witch',
        status: 'used',
        used: { roleId: 'bad-witch', day: table.day },
      }
    )
    expect(roleCinematicsAfter(table, cancelled)).toEqual(['bad-witch'])
  })

  it('plays the player’s private same-phase role as soon as the choice commits', () => {
    const night = withRoles(season('night'), {
      guestId: human.id,
      roleId: 'doctor',
      status: 'ready',
    })
    const protectedNight = resolveNightCastleRole(night, commandToken(night), target)
    expect(protectedNight.phase).toBe('night')
    expect(roleCinematicsAfter(night, protectedNight)).toEqual(['doctor'])

    const aiProtectedNight = withRoles(night, {
      guestId: loyal,
      roleId: 'doctor',
      status: 'used',
      used: { roleId: 'doctor', day: night.day, targetId: target },
    })
    expect(roleCinematicsAfter(night, aiProtectedNight)).toEqual([])
    expect(roleCinematicsAfter(night, { ...protectedNight, id: 'another-season' })).toEqual([])
    expect(
      roleCinematicsAfter(night, {
        ...protectedNight,
        options: { ...protectedNight.options, castleRoles: false },
      })
    ).toEqual([])
  })

  it('plays the Introvert film on entry to an affected Social phase', () => {
    const dawn = withRoles(season('dawn'), {
      guestId: human.id,
      roleId: 'introvert',
      status: 'ready',
    })
    const social: Run = { ...dawn, phase: 'social' }
    expect(roleCinematicsAfter(dawn, social)).toEqual(['introvert'])
    expect(roleCinematicsAfter(social, { ...social, revision: social.revision + 1 })).toEqual([])
    expect(roleCinematicsAfter({ ...dawn, day: 5 }, { ...social, day: 5 })).toEqual([])
  })

  it('shows a public Medium return once and keeps later private notes quiet', () => {
    const night = season('night-resolved')
    const dawn = { ...night, phase: 'dawn' as const, day: night.day + 1 }
    const revived = withRoles(dawn, {
      guestId: loyal,
      roleId: 'medium',
      status: 'used',
      used: { roleId: 'medium', day: dawn.day, targetId: target, publicLoyal: true },
    })
    const updatedNotes = withRoles(revived, {
      guestId: loyal,
      roleId: 'medium',
      status: 'used',
      used: {
        roleId: 'medium',
        day: dawn.day,
        targetId: target,
        publicLoyal: true,
        laterBetrayerExit: 'hidden',
      },
    })
    expect(roleCinematicsAfter(night, revived)).toEqual(['medium'])
    expect(roleCinematicsAfter(revived, updatedNotes)).toEqual([])
  })

  it('shows a Politician’s order to the directed voter only', () => {
    const table = season('round-table')
    const order = (voterId: string) =>
      withRoles(table, {
        guestId: loyal,
        roleId: 'politician',
        status: 'used',
        used: { roleId: 'politician', day: table.day, voterId, targetId: target },
      })
    const directed = order(human.id)
    expect(roleCinematicsAfter(table, directed)).toEqual(['politician'])
    expect(roleCinematicsAfter(table, order(ally))).toEqual([])
    expect(roleCinematicsAfter(directed, { ...directed, revision: directed.revision + 1 })).toEqual(
      []
    )
  })

  it('plays the curse only once the player survives and turns at dawn', () => {
    const night = withRoles(season('night'), {
      guestId: human.id,
      roleId: 'cursed',
      status: 'ready',
    })
    const blocked: Run = {
      ...night,
      phase: 'night-resolved',
      private: {
        ...night.private,
        pendingNight: { targetId: human.id, blocked: true, castleEffect: { kind: 'cursed' } },
      },
    }
    expect(roleCinematicsAfter(night, blocked)).toEqual([])

    const dawn = revealDawn(blocked, commandToken(blocked))
    expect(dawn.phase).toBe('dawn')
    expect(dawn.private.betrayers).toContain(human.id)
    expect(roleCinematicsAfter(blocked, dawn)).toEqual(['cursed'])
    expect(roleCinematicsAfter(dawn, { ...dawn, revision: dawn.revision + 1 })).toEqual([])
  })

  it('keeps sealed ballots private and announces an unsealing only to eligible teammates', () => {
    const night = season('night')
    const resolved = (voterId: string): Run => ({
      ...night,
      phase: 'night-resolved',
      private: {
        ...night.private,
        pendingNight: {
          targetId: target,
          blocked: false,
          sealedBallot: { voterId, targetId: target, shortlist: [target] },
        },
      },
    })
    const ballot = resolved(human.id)
    expect(roleCinematicsAfter(night, ballot)).toEqual(['secret-betrayer'])
    expect(roleCinematicsAfter(night, resolved(actor))).toEqual([])
    expect(roleCinematicsAfter(ballot, { ...ballot, revision: ballot.revision + 1 })).toEqual([])

    const dawn = withRoles(season('dawn'), {
      guestId: actor,
      roleId: 'secret-betrayer',
      status: 'ready',
    })
    const unsealed = withRoles(dawn, {
      guestId: actor,
      roleId: 'secret-betrayer',
      status: 'used',
      used: { roleId: 'secret-betrayer', day: dawn.day },
    })
    const teammate = {
      ...unsealed,
      private: { ...unsealed.private, betrayers: [human.id, actor, ally] },
    }
    expect(roleCinematicsAfter(dawn, unsealed)).toEqual([])
    expect(roleCinematicsAfter(dawn, teammate)).toEqual(['secret-betrayer'])
    expect(
      roleCinematicsAfter(dawn, {
        ...teammate,
        seats: teammate.seats.map((seat) =>
          seat.id === human.id ? { ...seat, exit: { day: 3, cause: 'night' } } : seat
        ),
      })
    ).toEqual([])
  })
})
