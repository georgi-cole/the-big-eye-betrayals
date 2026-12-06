import { compareReportAccounts } from './investigationEvidence.ts'
import { isVoteClaim } from './investigationRecords.ts'
import type { IntelReport } from './investigationRecords.ts'
import type { Ballot } from './run.ts'

type BallotFact = Pick<Ballot, 'voterId' | 'targetId'>

type Connection = {
  id: string
  day: number
  guestIds: string[]
  reportIds?: string[]
  ballots?: BallotFact[]
  followUp?: { kind: 'source' | 'confront'; reportId: string }
}

export type IntelConnection = Connection &
  (
    | { kind: 'conflict' | 'shared-source' | 'unconfirmed-source'; guestId: string }
    | { kind: 'changed-position'; guestId: string; expectedId: string; publicDefense?: true }
    | { kind: 'changed-agreement'; guestId: string; expectedId: string }
    | { kind: 'public-pressure' }
  )

type VisibleIntel = {
  day: number
  humanId: string
  accounts: readonly Omit<IntelReport, 'incidentId'>[]
  votes: readonly { day: number; ballots: readonly BallotFact[] }[]
  agreements: readonly { day: number; guestId: string; targetId: string; changed: boolean }[]
  publicDefenses: readonly { day: number; speakerId: string; targetId: string }[]
}

const historyDays = 2
const priority: Record<IntelConnection['kind'], number> = {
  'public-pressure': 0,
  'changed-agreement': 1,
  conflict: 2,
  'changed-position': 3,
  'shared-source': 4,
  'unconfirmed-source': 5,
}

function accountConnections(accounts: VisibleIntel['accounts'], day: number) {
  const conversations = new Map<string, VisibleIntel['accounts'][number][]>()
  const followed = new Set(
    accounts.filter(({ method }) => method === 'source').map(({ referenceId }) => referenceId)
  )
  for (const account of accounts) {
    const { guestId, claim } = account
    if (!isVoteClaim(claim) || claim.day < day - historyDays || claim.day > day) continue
    const key = JSON.stringify([guestId, claim.day, claim.period, claim.behavior, claim.topicId])
    const group = conversations.get(key) ?? []
    group.push(account)
    conversations.set(key, group)
  }

  return [...conversations.entries()].flatMap(([key, group]): IntelConnection[] => {
    const first = group[0]
    if (!first?.claim) return []
    const claimDay = first.claim.day
    const { guestId } = first
    const candidates: IntelConnection[] = []
    for (const [index, account] of group.entries()) {
      for (const other of group.slice(index + 1)) {
        const comparison = compareReportAccounts(account, other)
        const source = [account, other].find(
          ({ id, access, speakerId, sourceId }) =>
            access === 'hearsay' && speakerId && !sourceId && !followed.has(id)
        )
        const differentReporters =
          account.speakerId !== other.speakerId || account.access !== other.access
        const base = {
          id: key,
          day: claimDay,
          guestId,
          guestIds: [guestId],
          reportIds: [account.id, other.id],
        }
        if (comparison === 'The accounts disagree about the same vote conversation.') {
          candidates.push({ ...base, kind: 'conflict' })
        } else if (
          comparison === 'Both accounts trace back to the same person.' &&
          differentReporters
        ) {
          candidates.push({ ...base, kind: 'shared-source' })
        } else if (
          comparison ===
            'The details match. The source of at least one account is still unknown.' &&
          source &&
          differentReporters
        ) {
          candidates.push({
            ...base,
            kind: 'unconfirmed-source',
            followUp: { kind: 'source', reportId: source.id },
          })
        }
      }
    }
    const best = candidates.sort((a, b) => priority[a.kind] - priority[b.kind])[0]
    return best ? [best] : []
  })
}

/** Only delivered accounts, personal agreements, and the archive of open ballots enter this view. */
export function buildIntelConnections({
  day,
  humanId,
  accounts,
  votes,
  agreements,
  publicDefenses,
}: VisibleIntel): IntelConnection[] {
  const recentVotes = votes
    .filter((vote) => vote.day >= day - historyDays && vote.day <= day)
    .sort((a, b) => b.day - a.day)
  const ballotFor = (voterId: string, voteDay: number) =>
    recentVotes
      .find((vote) => vote.day === voteDay)
      ?.ballots.find((ballot) => ballot.voterId === voterId)
  const suggestions = accountConnections(accounts, day)
  const positionKeys = new Set<string>()
  const addressed = new Set(
    accounts.filter(({ method }) => method === 'confront').map(({ referenceId }) => referenceId)
  )

  for (const { day, speakerId, targetId } of publicDefenses) {
    const ballot = ballotFor(speakerId, day)
    if (!ballot || ballot.targetId !== targetId) continue
    const key = `position:${day}:${speakerId}:${targetId}`
    if (positionKeys.has(key)) continue
    positionKeys.add(key)
    suggestions.push({
      id: key,
      kind: 'changed-position',
      day,
      guestId: speakerId,
      guestIds: [speakerId, targetId],
      expectedId: targetId,
      ballots: [ballot],
      publicDefense: true,
    })
  }
  for (const { id, guestId, claim, access } of accounts) {
    if (
      !isVoteClaim(claim) ||
      claim.denies ||
      claim.behavior !== 'defended' ||
      (access !== 'observed' && access !== 'firsthand')
    )
      continue
    const ballot = ballotFor(guestId, claim.day)
    if (!ballot || ballot.targetId !== claim.topicId) continue
    const key = `position:${claim.day}:${guestId}:${claim.topicId}`
    if (positionKeys.has(key)) continue
    positionKeys.add(key)
    suggestions.push({
      id: key,
      kind: 'changed-position',
      day: claim.day,
      guestId,
      guestIds: [guestId, claim.topicId],
      expectedId: claim.topicId,
      reportIds: [id],
      ballots: [ballot],
      followUp: addressed.has(id) ? undefined : { kind: 'confront', reportId: id },
    })
  }

  const agreementKeys = new Set<string>()
  for (const agreement of agreements) {
    const { day, guestId, targetId, changed } = agreement
    const key = `agreement:${day}:${guestId}`
    if (agreementKeys.has(key)) continue
    agreementKeys.add(key)
    const ballot = ballotFor(guestId, day)
    if (!changed || !ballot || ballot.targetId === targetId) continue
    suggestions.push({
      id: key,
      kind: 'changed-agreement',
      day,
      guestId,
      guestIds: [guestId, targetId, ballot.targetId],
      expectedId: targetId,
      ballots: [ballot],
    })
  }

  const latestVote = recentVotes[0]
  const votesAgainstPlayer = latestVote?.ballots.filter(({ targetId }) => targetId === humanId)
  if (latestVote && votesAgainstPlayer && votesAgainstPlayer.length >= 2) {
    suggestions.push({
      id: `pressure:${latestVote.day}`,
      kind: 'public-pressure',
      day: latestVote.day,
      guestIds: votesAgainstPlayer.map(({ voterId }) => voterId),
      ballots: votesAgainstPlayer,
    })
  }

  return suggestions
    .sort((a, b) => b.day - a.day || priority[a.kind] - priority[b.kind])
    .slice(0, 3)
}
