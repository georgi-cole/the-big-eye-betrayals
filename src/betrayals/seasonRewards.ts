import type { Run } from './run.ts'
import { doctorSelfWardUsed } from './castleRoles.ts'

type Checkpoint = Omit<Run, 'seasonRewards'>

export type SeasonRewards = {
  day?: Checkpoint
  table?: Checkpoint
  /** Older saves may contain this receipt. Those results remain ineligible for rewind. */
  finaleRevealed?: boolean
  rewindDeclined?: boolean
}

function isDayStart(run: Run) {
  return run.phase === 'dawn' || run.phase === 'final-challenge'
}

function isTableStart(run: Run) {
  return (
    (run.phase === 'round-table' || run.phase === 'final-banishment') &&
    !run.runoffIds?.length &&
    !run.tableCount &&
    run.tableSway === undefined &&
    !run.tableArguments?.length
  )
}

function humanElimination(run: Run): Run['seats'][number]['exit'] {
  const human = run.seats.find(({ id }) => id === run.humanId)
  if (human?.exit) return human.exit
  if (
    run.phase === 'night-resolved' &&
    run.private.pendingNight?.targetId === run.humanId &&
    !run.private.pendingNight.blocked
  ) {
    return {
      cause: run.private.pendingNight.ultimatumRefused ? 'ultimatum' : 'night',
      day: run.day,
    }
  }
}

function snapshot(run: Run): Checkpoint {
  const state = { ...run }
  delete state.seasonRewards
  delete state.presentation
  delete state.economy
  delete state.pendingAdBreak
  return state
}

/** Keep two clean snapshots, atomically alongside the season save. */
export function recordSeasonCheckpoints(previous: Run | null, next: Run): Run {
  const before = previous?.id === next.id ? previous : null
  const rewards = next.seasonRewards
  let day = rewards?.day
  let table = rewards?.table

  if (before && !humanElimination(before)) {
    if (day?.day !== before.day && isDayStart(before)) day = snapshot(before)
    if (table?.day !== before.day && isTableStart(before)) table = snapshot(before)
  }

  // Once out, retain the checkpoints for the player's elimination even when the season continues.
  if (!humanElimination(next)) {
    if (isDayStart(next) && (!before || next.day !== before.day || day?.day !== next.day)) {
      if (next.phase === 'dawn' || !before || next.day !== before.day) day = snapshot(next)
    }
    if (isTableStart(next) && (!before || before.phase !== next.phase)) table = snapshot(next)
  }

  if (day === rewards?.day && table === rewards?.table) return next
  return { ...next, seasonRewards: { ...rewards, day, table } }
}

export function validSeasonCheckpoint(candidate: Checkpoint, current: Run, type: 'day' | 'table') {
  return (
    candidate.id === current.id &&
    candidate.prizeRulesVersion === current.prizeRulesVersion &&
    candidate.seasonNumber === current.seasonNumber &&
    candidate.humanId === current.humanId &&
    candidate.day <= current.day &&
    candidate.revision <= current.revision &&
    candidate.seats.length === current.seats.length &&
    candidate.seats.every(({ id }, index) => current.seats[index].id === id) &&
    candidate.seats.some(({ id, exit }) => id === current.humanId && !exit) &&
    (type === 'day' ? isDayStart(candidate) : isTableStart(candidate))
  )
}

export function rewindOffer(run: Run) {
  if (run.seasonRewards?.finaleRevealed || run.seasonRewards?.rewindDeclined) return
  const loss = humanElimination(run)
  if (!loss || loss.cause === 'ultimatum') return
  const day = run.seasonRewards?.day
  if (day?.day === loss.day && validSeasonCheckpoint(day, run, 'day')) {
    return { type: 'day', checkpoint: day } as const
  }

  // Older saves can have the opening ballot and no checkpoint for this morning.
  const table = run.seasonRewards?.table
  if (
    loss.cause === 'banished' &&
    table?.day === loss.day &&
    validSeasonCheckpoint(table, run, 'table')
  ) {
    return { type: 'table', checkpoint: table } as const
  }
}

export function rewindSeason(run: Run): Run | undefined {
  const offer = rewindOffer(run)
  if (!offer) return
  const { checkpoint, type } = offer
  const human = run.seats.find(({ id }) => id === run.humanId)
  const doctor = run.private.castleRoles?.find(({ roleId }) => roleId === 'doctor')
  const castleRoles = checkpoint.private.castleRoles?.map((card) => {
    if (card.guestId === doctor?.guestId && doctorSelfWardUsed(doctor))
      return { ...card, selfWardUsed: true as const }
    return card
  })
  return {
    ...checkpoint,
    revision: run.revision + 1,
    economy: run.economy,
    ...(checkpoint.firstSeasonOpening &&
      run.firstSeasonOpening && {
        firstSeasonOpening: {
          ...checkpoint.firstSeasonOpening,
          tableResolved: run.firstSeasonOpening.tableResolved,
          nightResolved: run.firstSeasonOpening.nightResolved,
        },
      }),
    private: castleRoles ? { ...checkpoint.private, castleRoles } : checkpoint.private,
    pendingAdBreak: undefined,
    seats: human
      ? checkpoint.seats.map((seat) =>
          seat.id === human.id ? { ...seat, name: human.name, portrait: human.portrait } : seat
        )
      : checkpoint.seats,
    seasonRewards: {
      day: type === 'day' ? checkpoint : run.seasonRewards?.day,
      table: type === 'table' ? checkpoint : undefined,
    },
  }
}
