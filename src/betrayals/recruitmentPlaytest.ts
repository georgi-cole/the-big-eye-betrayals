import { getBetrayalsPortrait } from './betrayalsAppearance'
import { BETRAYALS_AI_POOL } from './cast'
import type { RecruitmentKind } from './recruitment'
import { startRun, type Run } from './run'

export function recruitmentPlaytestNight(kind: RecruitmentKind, take: string): Run {
  const invitation = kind === 'invitation'
  const day = invitation ? 9 : 10
  const guests = ['echo', 'ivy', 'dex', 'aria', 'zed', 'nova', 'finn', 'kai']
  const living = new Set(['human', ...guests.slice(0, invitation ? 8 : 5)])
  const cast = [
    ...guests.map((id) => BETRAYALS_AI_POOL.find((guest) => guest.id === id)!),
    ...BETRAYALS_AI_POOL.filter(({ id }) => !guests.includes(id)).slice(0, 16),
  ]
  const run = startRun(
    { id: 'human', name: 'You', portrait: getBetrayalsPortrait('pc-025') },
    cast,
    { publicMode: false, realityMode: 'off' },
    { id: 'qa-recruitment-' + take, roleSeed: 32, publicSeed: 407 }
  )
  const betrayers = invitation ? ['echo', 'ivy', 'lux', 'jax'] : ['echo', 'lux', 'jax']
  let departures = 0

  return {
    ...run,
    day,
    phase: 'night',
    pot: 24_101,
    dayFlow: { day, castleDay: true },
    seats: run.seats.map((seat) => {
      if (living.has(seat.id)) return seat
      const exitDay = Math.min(day, 1 + Math.floor(departures / 2))
      const cause = departures++ % 2 === 0 || betrayers.includes(seat.id) ? 'banished' : 'night'
      return { ...seat, exit: { day: exitDay, cause } }
    }),
    private: { ...run.private, betrayers, recruitmentSeed: invitation ? 47 : 0 },
  }
}
