import { isCurrentCommand, type CommandToken, type IncomingAnswer, type Run } from './run.ts'
import type { SocialEntry } from './run.ts'
import { hasPersonalAlliance } from './perception.ts'

export const OPENING_GUEST_IDS = ['kian', 'nova', 'ivy'] as const
export const GREAT_HALL_VICTIM_ID = 'ivy'
export type OpeningGuest = (typeof OPENING_GUEST_IDS)[number]
export type OpeningGreeting = 'kian' | 'nova' | 'neutral'
export type OpeningIntention = 'accept' | 'defer' | 'decline'

export const OPENING_BEATS = [
  'approach',
  'hall',
  'greeting',
  'reaction',
  'contact',
  'proposal',
  'answer',
  'blackout',
  'incident',
  'role',
  'protection',
  'breakfast',
  'immunity',
  'lunch',
  'complete',
  'skipped',
] as const
export type OpeningBeat = (typeof OPENING_BEATS)[number]

export type FirstSeasonOpening = {
  version: 1
  participants: readonly OpeningGuest[]
  beat: OpeningBeat
  greeting?: OpeningGreeting
  contact?: OpeningGuest
  intention?: OpeningIntention
  pactGuest?: 'kian' | 'nova'
  breakfastReply?: IncomingAnswer
  socialAction?: true
  hallMurder?: 'pending' | 'revealed'
  skippedConversations?: true
  grant?: { accountId: string; seasonId: string }
  tableResolved?: true
  nightResolved?: true
}

export type OpeningAction =
  | { kind: 'continue' | 'skip' }
  | { kind: 'greeting'; value: OpeningGreeting }
  | { kind: 'contact'; value: OpeningGuest }
  | { kind: 'intention'; value: OpeningIntention }
  | { kind: 'pact'; value: 'accept' | 'decline' | 'nova' }

export function firstSeasonOpening(grant?: FirstSeasonOpening['grant']): FirstSeasonOpening {
  return {
    version: 1,
    participants: OPENING_GUEST_IDS,
    beat: 'approach',
    hallMurder: 'pending',
    pactGuest: 'kian',
    ...(grant && { grant }),
  }
}

export function openingInProgress(opening?: FirstSeasonOpening) {
  return opening !== undefined && opening.beat !== 'complete' && opening.beat !== 'skipped'
}

export function isOpeningCinematic(beat?: OpeningBeat) {
  return (
    beat === 'protection' ||
    (beat !== undefined && OPENING_BEATS.indexOf(beat) < OPENING_BEATS.indexOf('role'))
  )
}

export function awaitsOpeningFilm(beat?: OpeningBeat) {
  // The retired hall beat still occurs in saves made before the original film was restored.
  return beat === 'approach' || beat === 'hall'
}

export function openingReceipt(run: Pick<Run, 'id'>, event: string) {
  return run.id + ':opening:v1:' + event
}

export function openingContactEntry(
  run: Run,
  guestId: OpeningGuest,
  kind: SocialEntry['kind'],
  accepted?: boolean
): SocialEntry {
  return { day: run.day, actorId: guestId, recipientId: run.humanId, kind, accepted }
}

export function advanceOpening(run: Run, token: CommandToken, action: OpeningAction): Run {
  const opening = run.firstSeasonOpening
  if (!opening || !openingInProgress(opening) || !isCurrentCommand(run, token)) return run
  let next: FirstSeasonOpening
  let entry: SocialEntry | undefined
  let seats = run.seats
  if (action.kind === 'skip') {
    if (opening.hallMurder === 'pending') {
      if (opening.beat === 'blackout') return run
      next = { ...opening, beat: 'blackout', skippedConversations: true }
    } else next = { ...opening, beat: 'skipped' }
  } else if (action.kind === 'continue') {
    const beat = {
      approach: 'greeting',
      hall: 'greeting',
      reaction: 'contact',
      answer: opening.hallMurder === 'pending' ? 'blackout' : 'role',
      blackout: 'incident',
      incident: opening.skippedConversations ? 'skipped' : 'role',
      lunch: 'complete',
    } as const
    const to = beat[opening.beat as keyof typeof beat]
    if (!to || (opening.beat === 'lunch' && run.pendingChallengePrize)) return run
    next = { ...opening, beat: to }
    if (opening.beat === 'blackout') {
      const victim = run.seats.find(({ id, exit }) => id === GREAT_HALL_VICTIM_ID && !exit)
      if (!victim || opening.hallMurder !== 'pending') return run
      seats = run.seats.map((seat) =>
        seat === victim ? { ...seat, exit: { cause: 'plain-sight', day: run.day } } : seat
      )
      next = { ...next, hallMurder: 'revealed' }
    }
  } else if (action.kind === 'greeting' && opening.beat === 'greeting') {
    next = { ...opening, beat: 'reaction', greeting: action.value }
    if (action.value !== 'neutral') entry = openingContactEntry(run, action.value, 'rapport')
  } else if (action.kind === 'contact' && opening.beat === 'contact') {
    if (!opening.participants.includes(action.value)) return run
    next = { ...opening, beat: 'proposal', contact: action.value }
  } else if (action.kind === 'intention' && opening.beat === 'proposal' && opening.contact) {
    next = { ...opening, beat: 'answer', intention: action.value }
    if (action.value !== 'decline' && opening.contact !== opening.greeting)
      entry = openingContactEntry(run, opening.contact, 'rapport')
  } else if (action.kind === 'pact' && opening.beat === 'protection' && opening.pactGuest) {
    const guest = opening.pactGuest
    if (run.phase !== 'dawn' || run.day !== 1) return run
    if (action.value === 'nova') {
      if (guest !== 'kian' || !seats.some(({ id, exit }) => id === 'nova' && !exit)) return run
      next = { ...opening, pactGuest: 'nova' }
    } else {
      next = { ...opening, beat: 'breakfast' }
      if (
        action.value === 'accept' &&
        seats.some(({ id, exit }) => id === guest && !exit) &&
        !hasPersonalAlliance(run.social, guest, run.humanId)
      ) {
        entry = openingContactEntry(run, guest, 'alliance', true)
      }
    }
  } else {
    return run
  }
  return {
    ...run,
    seats,
    revision: run.revision + 1,
    firstSeasonOpening: next,
    social: entry ? [...run.social, entry] : run.social,
  }
}

export function syncOpeningProgress(before: Run, after: Run): Run {
  const opening = after.firstSeasonOpening
  if (!opening || !openingInProgress(opening)) return after
  let next = opening
  if (opening.beat === 'role' && before.phase === 'role-reveal' && after.phase === 'dawn') {
    next = {
      ...opening,
      beat: opening.hallMurder === 'revealed' && opening.pactGuest ? 'protection' : 'breakfast',
    }
  } else if (opening.beat === 'breakfast' && after.phase === 'immunity') {
    next = { ...opening, beat: 'immunity' }
  } else if (
    opening.beat === 'immunity' &&
    after.phase === 'after-immunity' &&
    !after.pendingChallengePrize
  ) {
    next = { ...opening, beat: 'lunch' }
  } else if (opening.beat === 'breakfast' && opening.breakfastReply && !opening.socialAction) {
    const checkedIn = after.social
      .slice(before.social.length)
      .some(
        ({ actorId, recipientId }) => actorId === after.humanId && recipientId === opening.contact
      )
    if (checkedIn) next = { ...opening, socialAction: true }
  }
  return next === opening ? after : { ...after, firstSeasonOpening: next }
}

export function openingContactFollowUp(run: Run) {
  const opening = run.firstSeasonOpening
  const afterChallenge = opening?.hallMurder === 'revealed'
  const available = afterChallenge
    ? run.phase === 'after-immunity' && !run.pendingChallengePrize
    : run.phase === 'dawn' && (opening?.beat === 'breakfast' || opening?.beat === 'skipped')
  if (run.day !== 1 || !opening || !(opening.breakfastReply || available)) return
  const { contact, intention } = opening
  if (!contact || !intention) return
  const speaker = run.seats.find(({ id, exit }) => id === contact && !exit)
  if (speaker)
    return {
      contact,
      speaker,
      intention,
      id: openingReceipt(run, 'breakfast'),
      required: !afterChallenge && opening.beat === 'breakfast' && !opening.breakfastReply,
      afterChallenge,
    }
}

export function openingTableProtected(run: Run, target: string) {
  return target === run.humanId && !!run.firstSeasonOpening && !run.firstSeasonOpening.tableResolved
}

export function openingNightProtected(run: Run, target: string) {
  return target === run.humanId && !!run.firstSeasonOpening && !run.firstSeasonOpening.nightResolved
}

export function finishOpeningBoundary(run: Run, boundary: 'tableResolved' | 'nightResolved'): Run {
  const opening = run.firstSeasonOpening
  return opening && !opening[boundary]
    ? { ...run, firstSeasonOpening: { ...opening, [boundary]: true } }
    : run
}

export function recordOpeningAnswer(run: Run, id: string, answer: IncomingAnswer): Run {
  return {
    ...run,
    firstSeasonOpening: run.firstSeasonOpening && {
      ...run.firstSeasonOpening,
      breakfastReply: answer,
    },
    incomingResponses: { ...run.incomingResponses, [id]: answer },
  }
}

export function validFirstSeasonOpening(value: unknown, run: Run): boolean {
  if (value === undefined) return true
  if (!value || typeof value !== 'object') return false
  const opening = value as FirstSeasonOpening
  const { beat, participants, greeting, contact, intention, breakfastReply } = opening
  const index = OPENING_BEATS.indexOf(beat)
  const bypassedConversations = beat === 'skipped' || opening.skippedConversations === true
  const victim = run.seats.find(({ id }) => id === GREAT_HALL_VICTIM_ID)
  return (
    opening.version === 1 &&
    index >= 0 &&
    Array.isArray(participants) &&
    participants.length === OPENING_GUEST_IDS.length &&
    OPENING_GUEST_IDS.every(
      (id, i) =>
        participants[i] === id && run.seats.some((seat) => seat.id === id && id !== run.humanId)
    ) &&
    (greeting === undefined ||
      greeting === 'kian' ||
      greeting === 'nova' ||
      greeting === 'neutral') &&
    (contact === undefined || OPENING_GUEST_IDS.includes(contact)) &&
    (opening.pactGuest === undefined ||
      opening.pactGuest === 'kian' ||
      opening.pactGuest === 'nova') &&
    (intention === undefined ||
      (contact !== undefined &&
        (intention === 'accept' || intention === 'defer' || intention === 'decline'))) &&
    (breakfastReply === undefined ||
      (intention !== undefined && ['engage', 'listen', 'dismiss'].includes(breakfastReply))) &&
    run.incomingResponses?.[openingReceipt(run, 'breakfast')] === breakfastReply &&
    (opening.socialAction === undefined ||
      (opening.socialAction === true && breakfastReply !== undefined)) &&
    (opening.grant === undefined ||
      (opening.grant &&
        typeof opening.grant.accountId === 'string' &&
        opening.grant.accountId.length > 0 &&
        opening.grant.seasonId === run.id &&
        run.options.castleRoles === true &&
        run.options.realityMode !== 'off')) &&
    (opening.tableResolved === undefined || opening.tableResolved === true) &&
    (opening.nightResolved === undefined || opening.nightResolved === true) &&
    (opening.skippedConversations === undefined ||
      (opening.skippedConversations === true &&
        opening.hallMurder !== undefined &&
        (beat === 'blackout' || beat === 'incident' || beat === 'skipped'))) &&
    (opening.hallMurder === undefined
      ? beat !== 'blackout' && beat !== 'incident'
      : opening.hallMurder === 'pending'
        ? !victim?.exit && index <= OPENING_BEATS.indexOf('blackout')
        : opening.hallMurder === 'revealed' &&
          index >= OPENING_BEATS.indexOf('incident') &&
          (run.day > 1 || victim?.exit?.cause === 'plain-sight')) &&
    (bypassedConversations ||
      index < OPENING_BEATS.indexOf('reaction') ||
      greeting !== undefined) &&
    (bypassedConversations || index < OPENING_BEATS.indexOf('proposal') || contact !== undefined) &&
    (bypassedConversations || index < OPENING_BEATS.indexOf('answer') || intention !== undefined) &&
    (index > OPENING_BEATS.indexOf('role') || run.phase === 'role-reveal') &&
    (beat !== 'protection' ||
      (run.phase === 'dawn' && run.day === 1 && opening.pactGuest !== undefined)) &&
    (beat !== 'breakfast' || run.phase === 'dawn') &&
    (beat !== 'immunity' || run.phase === 'immunity' || !!run.pendingChallengePrize) &&
    (beat !== 'lunch' || (run.phase === 'after-immunity' && !run.pendingChallengePrize))
  )
}
