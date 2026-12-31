import { seasonVictoryAmount } from './economy'
import type { CinematicSceneData } from './CinematicScene'
import { hotelBedroomAngles, hotelNightSkies, type NightRoom } from './hotelBedroomArt'
import { CASTLE_ROLE_CATALOG } from './castleRoles'
import { aiGoodWitch, conclaveGuests, describeConclaveVerdict, hasActiveBetrayer } from './night'
import { ULTIMATUM_MIN_CAST, recruitmentAnswerFor, recruitmentFor } from './recruitment'
import { activeBetrayerIds, type PresentationCue, type Run } from './run'
import { GREAT_HALL_VICTIM_ID } from './firstSeasonOpening'
import { welcomeHallArt } from './firstSeasonOpeningArt'

export function presentationAfter(
  before: Run,
  after: Run,
  playNightFilm = true
): PresentationCue[] {
  if (before.id !== after.id) return []
  if (
    before.firstSeasonOpening?.beat === 'incident' &&
    after.firstSeasonOpening?.hallMurder === 'revealed' &&
    (after.firstSeasonOpening.beat === 'role' || after.firstSeasonOpening.beat === 'skipped')
  )
    return ['great-hall-verdict']
  if (
    after.phase === 'night' &&
    after.private.recruitment?.pending?.targetId === after.humanId &&
    !before.private.recruitment?.pending
  )
    return ['recruitment-offer']
  if (
    before.phase === 'night' &&
    (after.private.recruitment?.ultimatumAnswer
      ? before.private.recruitment?.ultimatumAnswer !== after.private.recruitment.ultimatumAnswer
      : before.phase !== after.phase) &&
    recruitmentAnswerFor(after, after.humanId)
  )
    return ['recruitment-answer']
  if (before.phase === after.phase) return []

  if (after.phase === 'settled') {
    if (before.phase === 'night-resolved' && playNightFilm)
      return ['castle-wakes', 'finale', 'credits', 'promo']
    if (before.phase === 'table-reveal') return ['departure', 'finale', 'credits', 'promo']
    if (before.phase === 'end-vote' && after.fireVotes?.length)
      return ['fire-verdict', 'finale', 'credits', 'promo']
    return ['finale', 'credits', 'promo']
  }

  switch (before.phase) {
    case 'role-reveal':
      return after.phase === 'dawn' ? ['sunrise'] : []
    case 'immunity':
      return ['shield']
    case 'safety':
      return ['safety-results']
    case 'shield-deals':
      return after.day === 1 ? ['round-table'] : []
    case 'end-vote':
      return after.phase === 'final-banishment' ? ['fire-verdict', 'round-table'] : []
    case 'round-table':
      if (after.phase !== 'night' || !playNightFilm) return []
      return !aiGoodWitch(after) && conclaveGuests(after, after.humanId).length
        ? ['nightfall', 'conclave-arrival']
        : ['nightfall']
    case 'table-reveal':
      if (after.phase === 'final-challenge')
        return after.loyalSweep ? ['departure'] : ['departure', 'final-five']
      if (after.phase !== 'night' || !playNightFilm) return ['departure']
      return !aiGoodWitch(after) && conclaveGuests(after, after.humanId).length
        ? ['departure', 'nightfall', 'conclave-arrival']
        : ['departure', 'nightfall']
    case 'cocktail':
      if (after.phase !== 'night' || !playNightFilm) return []
      return !aiGoodWitch(after) && conclaveGuests(after, after.humanId).length
        ? ['nightfall', 'conclave-arrival']
        : ['nightfall']
    case 'final-challenge':
      return after.loyalSweep && after.phase === 'end-vote' && after.ruleset !== 'balanced-v2'
        ? ['final-five']
        : []
    case 'night': {
      if (after.loyalSweep) return []
      const decision = after.private.pendingNight
      if (decision?.castleEffect?.kind === 'good-witch' || !hasActiveBetrayer(before)) return []
      if (after.dayFlow?.castleDay) {
        const cue: PresentationCue =
          decision?.sealedBallot?.voterId === after.humanId ||
          conclaveGuests(after, after.humanId).length
            ? 'conclave-seal'
            : 'conclave-shadow'
        const cues: PresentationCue[] = playNightFilm ? [cue] : []
        if (decision?.targetId && !decision.blocked && !decision.ultimatumRefused)
          cues.push('death-letter')
        return cues
      }
      if (decision?.targetId === after.humanId && !decision.blocked && !decision.ultimatumRefused)
        return playNightFilm ? ['death-letter'] : []
      const participating = after.seats.some(({ id, exit }) => id === after.humanId && !exit)
      return playNightFilm && participating && after.private.betrayers.includes(after.humanId)
        ? ['conclave-seal']
        : []
    }
    case 'night-resolved': {
      const victim = after.lastDawn?.eliminatedId
      const morning: PresentationCue[] = playNightFilm ? ['castle-wakes'] : []
      const arrival: PresentationCue[] =
        after.phase === 'final-challenge' && !after.loyalSweep ? ['final-five'] : []
      if (!victim) return [...morning, ...arrival]
      if (before.private.pendingNight?.filmPlayed)
        return arrival.length ? [...morning, 'awakening', ...arrival] : morning
      if (
        playNightFilm &&
        victim !== after.humanId &&
        !before.private.pendingNight?.ultimatumRefused
      )
        morning.unshift('death-letter')
      return [...morning, 'awakening', ...arrival]
    }
    default:
      return []
  }
}

const weather = ['clear', 'mist', 'rain', 'snow'] as const
export type CastleWeather = (typeof weather)[number]
const castleNightShots = ['courtyard', 'ridge', 'west-tower', 'gate', 'east-wing'] as const
export type CastleNightShot = (typeof castleNightShots)[number]

export function castleNightShot(run: Pick<Run, 'publicSeed'>, night: number): CastleNightShot {
  return castleNightShots[((run.publicSeed >>> 0) + night - 1) % castleNightShots.length]
}

const roomAngles = [undefined, ...hotelBedroomAngles]

function hotelNight(run: Run, night: number) {
  const skyIndex = (run.publicSeed >>> 0) + night - 1
  const skyCycle = Math.floor(skyIndex / hotelNightSkies.length)
  const nightRoom: NightRoom = {
    sky: hotelNightSkies[skyIndex % hotelNightSkies.length],
    silhouette: (night + skyCycle) % 2 === 0 ? 'narrow' : 'broad',
    angle: roomAngles[skyIndex % roomAngles.length],
  }
  return { nightRoom, weather: castleWeather(run, night) }
}

const dawnLossLines = [
  (name: string) => `Everyone looked around. ${name} was nowhere to be found.`,
  (name: string) => `The sun came up, but ${name} didn’t.`,
  (name: string) => `The guests gathered at dawn. ${name}’s chair stayed empty.`,
  (name: string) => `Morning light reached the castle. ${name} never walked through the door.`,
]

export function dawnBroadcast(run: Pick<Run, 'lastDawn' | 'seats' | 'publicSeed'>) {
  if (!run.lastDawn) return 'The observatory opens.'
  const { day, eliminatedId } = run.lastDawn
  if (!eliminatedId) return 'Everyone returned.'
  const guest = run.seats.find(({ id }) => id === eliminatedId)
  if (!guest) return 'One guest was missing when the castle woke.'
  // Keep the broadcast consistent if the player reloads or revisits this morning.
  const variant = ((run.publicSeed >>> 0) + day) % dawnLossLines.length
  return dawnLossLines[variant](guest.name)
}

const nightLines = [
  'Everyone is trying to sleep. However, evil never sleeps.',
  'The castle has gone quiet. Somewhere, a door opens.',
  'The lights are out. Behind one door, the night is just beginning.',
  'Most of the castle is asleep. Footsteps still echo below.',
]

const lateNightLines = [
  'The corridors are still. Dawn is close.',
  'The night is almost over. The castle will gather at dawn.',
  'The last hours of darkness pass in silence. Soon, the castle will wake.',
]

export function nightBroadcast(run: Pick<Run, 'day' | 'phase' | 'publicSeed'>) {
  const nightLinesForPhase = run.phase === 'night-resolved' ? lateNightLines : nightLines
  return nightLinesForPhase[((run.publicSeed >>> 0) + run.day - 1) % nightLinesForPhase.length]
}

export function departurePowerBroadcasts(
  run: Run,
  label: (id: string) => string,
  t: (source: string, params?: Record<string, string>) => string
) {
  return (run.private.castleRoles ?? []).flatMap(({ guestId, used }) => {
    if (used?.day !== run.day || (used.roleId !== 'last-will' && used.roleId !== 'kamikaze'))
      return []

    const exit = run.seats.find(({ id }) => id === guestId)?.exit
    const owner = label(guestId)
    const trigger = t(
      exit?.cause === 'banished'
        ? 'After being banished, {owner}'
        : exit?.cause === 'night'
          ? 'After being eliminated overnight, {owner}'
          : 'On leaving the castle, {owner}',
      { owner }
    )
    const target = label(used.targetId)
    if (used.roleId === 'kamikaze') {
      return [
        {
          guestId,
          text: t(
            used.mark
              ? '{trigger} marked {target} for scrutiny with Kamikaze.'
              : used.blocked
                ? '{trigger} used Kamikaze to try to take another guest along. {target} stayed in the game.'
                : '{trigger} used Kamikaze to take another guest along. {target} was eliminated.',
            { trigger, target }
          ),
        },
      ]
    }

    const side = t(used.allegiance === 'betrayer' ? 'the Betrayers' : 'the Loyals')
    return [
      {
        guestId,
        text: used.revealedRole
          ? t(
              '{trigger} used Last Will to reveal one guest. {target} belongs to {side} and holds the {role} role.',
              { trigger, target, side, role: t(CASTLE_ROLE_CATALOG[used.revealedRole].title) }
            )
          : t('{trigger} used Last Will to reveal one guest. {target} belongs to {side}.', {
              trigger,
              target,
              side,
            }),
      },
    ]
  })
}

export function castleWeather(run: Run, day = run.day): CastleWeather {
  const mix = Math.imul(run.publicSeed ^ Math.imul(day, 3851), 0x45d9f3b)
  return weather[((mix ^ (mix >>> 16)) >>> 0) % weather.length]
}

export function cinematicFor(
  run: Run,
  cue: Exclude<
    PresentationCue,
    'safety-results' | 'sunrise' | 'credits' | 'promo' | 'fire-verdict'
  >,
  actorId: string | null,
  castleExterior: string,
  translate?: (source: string) => string,
  displayName?: (id: string, fallback: string) => string
): CinematicSceneData {
  const scene = { kind: cue, id: [run.id, run.day, run.revision, cue].join(':') }
  const seat = (id?: string | null) => run.seats.find((contestant) => contestant.id === id)
  const victim = run.lastDawn?.day === run.day ? run.lastDawn.eliminatedId : null
  const cast = run.seats.filter(({ exit }) => !exit)
  const guests = (members: typeof run.seats) =>
    members.map((member) => ({ ...member, human: member.id === run.humanId }))
  switch (cue) {
    case 'nightfall':
      return {
        ...scene,
        weather: castleWeather(run),
        castleNightShot: castleNightShot(run, run.day),
      }
    case 'castle-wakes':
      return {
        ...scene,
        weather: castleWeather(run),
        nightWeather: castleWeather(run, Math.max(1, run.day - 1)),
        castleNightShot: castleNightShot(run, Math.max(1, run.day - 1)),
      }
    case 'conclave-shadow':
      return { ...scene, subtitle: 'Whispers drift through the dark.' }
    case 'conclave-arrival': {
      const guestsInRoom = conclaveGuests(run, actorId)
      return {
        ...scene,
        cast: guestsInRoom,
        conclaveOpening: actorId === run.humanId && !run.private.humanConclaveGuestIds?.length,
        backdrop: guestsInRoom.length
          ? undefined
          : import.meta.env.BASE_URL + 'assets/betrayals/night.jpg',
        title: guestsInRoom.length ? 'The Conclave' : 'Lights out',
      }
    }
    case 'conclave-seal': {
      return {
        ...scene,
        cast: conclaveGuests(run, actorId),
        subtitle:
          describeConclaveVerdict(run, actorId, translate, displayName) ??
          'The decision stays behind closed doors.',
      }
    }
    case 'sunset':
      return { ...scene, backdrop: castleExterior, weather: castleWeather(run), cast }
    case 'awakening':
      return {
        ...scene,
        cast: guests(run.seats),
        repeat: !victim,
        weather: castleWeather(run),
        darkSeatId: victim ?? undefined,
        subtitle: victim ? seat(victim)?.name + ' is missing.' : 'Everyone returned.',
      }
    case 'shield':
      return { ...scene, subject: seat(run.immunityId) }
    case 'shared-chain-results':
      return { ...scene, teamBank: run.pendingChallengePrize?.amount }
    case 'great-hall-verdict': {
      const subject = seat(GREAT_HALL_VICTIM_ID)
      return {
        ...scene,
        backdrop: welcomeHallArt,
        subject: subject ? guests([subject])[0] : undefined,
      }
    }
    case 'death-letter': {
      const beforeDawn = run.phase === 'night-resolved'
      const subject = seat(beforeDawn ? run.private.pendingNight?.targetId : victim)
      const night = Math.max(1, run.day - Number(!beforeDawn))
      return {
        ...scene,
        ...hotelNight(run, night),
        subject: subject ? guests([subject])[0] : undefined,
        openingTitle: beforeDawn ? undefined : 'What happened during the night…',
      }
    }
    case 'recruitment-offer': {
      const offer = recruitmentFor(run, actorId)
      if (offer?.kind !== 'offer' || offer.offerKind === 'legacy') return scene
      const subject = seat(actorId)
      return {
        ...scene,
        ...hotelNight(run, run.day),
        subject: subject && guests([subject])[0],
        recruitment: {
          kind: offer.offerKind,
          recruiter: seat(offer.recruiterId),
          continueTonight: offer.offerKind === 'ultimatum' && cast.length >= ULTIMATUM_MIN_CAST,
        },
      }
    }
    case 'recruitment-answer': {
      const answer = recruitmentAnswerFor(run, actorId)
      if (!answer) return scene
      const recruiter =
        answer.kind === 'ultimatum'
          ? seat(answer.recruiterId ?? activeBetrayerIds(run).find((id) => id !== actorId))
          : undefined
      const recipient = seat(answer.recipientId)
      return {
        ...scene,
        ...hotelNight(run, run.day),
        subject: recipient && guests([recipient])[0],
        recruitment: {
          kind: answer.kind,
          accepted: answer.accepted,
          showDelivery: answer.showDelivery,
          continueTonight: answer.continueTonight,
          recruiter,
        },
      }
    }
    case 'elimination':
      return { ...scene, subject: seat(victim) }
    case 'final-five':
      return {
        ...scene,
        cast: guests(
          run.loyalSweep?.finalists
            ? cast.filter(({ id }) => run.loyalSweep?.finalists?.includes(id))
            : cast
        ),
        title: 'The Final Five',
        subtitle: run.loyalSweep
          ? 'The Loyals won the hunt.'
          : 'One last challenge. One shared pot.',
      }
    case 'departure': {
      const banished = seat(run.lastTable?.banishedId)
      const subject = banished?.exit?.day === run.day ? banished : undefined
      const role = subject?.exit?.revealedRole
      return {
        ...scene,
        subject: subject ? guests([subject])[0] : undefined,
        role: role ? (role === 'loyal' ? 'Loyal' : 'Betrayer') : undefined,
      }
    }
    case 'round-table':
      return {
        ...scene,
        cast,
        title: run.phase === 'final-banishment' ? 'Final banishment' : undefined,
      }
    case 'finale': {
      const result = run.result
      return {
        ...scene,
        title:
          result?.winningRole === 'none'
            ? 'The pot burns'
            : result?.winningRole === 'loyal'
              ? 'The Loyals win'
              : 'The Betrayers win',
        winners: result ? guests(cast.filter(({ id }) => Object.hasOwn(result.payouts, id))) : [],
        winnerPayouts:
          result &&
          Object.fromEntries(
            Object.keys(result.payouts).map((id) => [id, seasonVictoryAmount(run, id)])
          ),
        revealedBetrayers: result
          ? run.seats
              .filter(({ id }) => run.private.betrayers.includes(id))
              .map(({ id, name }) => ({ id, name }))
          : [],
        verdict: result?.winningRole === 'none' ? undefined : result?.winningRole,
        finaleResult: result,
        loyalSweep: Boolean(run.loyalSweep),
      }
    }
    case 'interlude':
      return { ...scene, title: 'Social' }
  }
}
