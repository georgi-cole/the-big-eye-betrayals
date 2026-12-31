import type { Run } from './run.ts'

export type TableObservation =
  | { kind: 'vote-against-me' }
  | { kind: 'changed-case'; topicId: string; voteId: string }
  | { kind: 'dawn-vote'; departedId: string }
  | { kind: 'my-vote' }
  | { kind: 'voting-pattern'; voteId: string; earlierVoteId: string }
  | { kind: 'stood-up-for'; guestId: string }
  | { kind: 'tally'; votes: number }

/** Only already public ballots and statements can be used as evidence in the next debate. */
export function tableObservation(
  run: Run,
  speakerId: string,
  targetId: string
): TableObservation | undefined {
  const table = run.lastTable
  if (!table || table.blind) return
  const ballots = table.revealedBallots ?? []
  const targetVote = ballots.find(({ voterId }) => voterId === targetId)
  if (targetVote?.targetId === speakerId) return { kind: 'vote-against-me' }

  // An accusation can be compared with the free first ballot. A runoff
  // restricts candidates and cannot be evidence of a changed opinion.
  const freelyChosen = (table.firstBallots ?? table.revealedBallots ?? []).find(
    ({ voterId }) => voterId === targetId
  )
  const before = table.campaigns?.filter((claim) => claim.speakerId === targetId).at(-1)
  if (before && freelyChosen && before.targetId !== freelyChosen.targetId)
    return { kind: 'changed-case', topicId: before.targetId, voteId: freelyChosen.targetId }

  const dawn = run.lastDawn?.day === run.day ? run.lastDawn.eliminatedId : null
  if (dawn && ballots.some((vote) => vote.voterId === dawn && vote.targetId === targetId))
    return { kind: 'dawn-vote', departedId: dawn }

  if (
    ballots.some(
      ({ voterId, targetId: candidate }) => voterId === speakerId && candidate === targetId
    )
  )
    return { kind: 'my-vote' }

  const tableDay = run.seats.find(({ id }) => id === table.banishedId)?.exit?.day ?? run.day - 1
  const earlierRecord = run.investigation?.votes
    .filter(({ day }) => day < tableDay)
    .sort((left, right) => right.day - left.day)[0]
  const earlier = (earlierRecord?.firstBallots ?? earlierRecord?.ballots)?.find(
    ({ voterId }) => voterId === targetId
  )
  if (freelyChosen && earlier && freelyChosen.targetId !== earlier.targetId)
    return {
      kind: 'voting-pattern',
      voteId: freelyChosen.targetId,
      earlierVoteId: earlier.targetId,
    }

  const defense = table.defenses?.find(({ speakerId: defender }) => defender === targetId)
  if (defense) return { kind: 'stood-up-for', guestId: defense.targetId }

  const votes = table.tally[targetId] ?? 0
  if (votes >= 2) return { kind: 'tally', votes }
}

export function specificTableObservation(observation: TableObservation | undefined): boolean {
  return Boolean(observation && observation.kind !== 'tally')
}
