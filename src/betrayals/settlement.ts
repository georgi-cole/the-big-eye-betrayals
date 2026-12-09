import { getSocialPersonality } from '../social/socialPersonalityBank.ts'
import { mulberry32, seededPickN } from '../store/rng.ts'
import { activeBetrayerIds, hashId, isCurrentCommand } from './run.ts'
import { getSocialView, relationship } from './perception.ts'
import type { CommandToken, EndVote, Run } from './run.ts'
import { resolutionPerspective, strongestCase } from './strategy.ts'
import { FINALE_CAST_SIZE, FINAL_SURVIVOR_COUNT } from './seasonPhases.ts'
import { fireRulesFor, fireVerdict, fireVoterIds } from './fireRules.ts'

type Reason = NonNullable<Run['result']>['reason']

export function intendsToEnd(run: Run, voterId: string): boolean {
  const roll = mulberry32(run.publicSeed ^ hashId(voterId) ^ (run.day * 97))()
  const tally = run.lastTable?.blind === false ? run.lastTable.tally : {}
  const danger = Math.min(1, (tally[voterId] ?? 0) / 4)
  if (run.private.betrayers.includes(voterId)) return roll >= 0.1 - danger * 0.08
  const revealed = run.seats.filter(({ exit }) => exit?.revealedRole === 'betrayer').length
  const contenders = run.seats.filter(({ id, exit }) => id !== voterId && !exit)
  const rivalIds = contenders.map(({ id }) => id)
  const perspective = resolutionPerspective(run, voterId, rivalIds)
  const uncertainty = strongestCase(perspective)
  const conversations = getSocialView(run, voterId)
  const personalTrust =
    contenders.reduce((sum, { id }) => sum + relationship(conversations, voterId, id).bond, 0) /
    Math.max(1, contenders.length)
  const riskTolerance = getSocialPersonality(voterId).riskTolerance
  const privateCase = conversations.some(
    (entry) =>
      entry.recipientId === voterId &&
      entry.day >= run.day - 1 &&
      rivalIds.includes(entry.suspectId ?? '') &&
      (entry.kind === 'question' ||
        (entry.kind === 'share-suspicion' && entry.reaction === 'landed'))
  )
  const heardRecruitment = run.private.recruitment?.anonymousClaim?.sharedWith === voterId
  const rivalPressure = Math.max(0, ...contenders.map(({ id }) => tally[id] ?? 0))
  const confidence =
    0.12 +
    revealed * 0.16 +
    danger * 0.18 +
    personalTrust * 0.19 +
    (riskTolerance - 0.5) * 0.13 -
    rivalPressure * 0.045 -
    uncertainty * 0.5 -
    (privateCase ? 0.09 : 0) -
    (heardRecruitment ? 0.08 : 0)
  return roll < Math.max(0.03, Math.min(0.92, confidence))
}

export function openLoyalSweep(run: Run): Run {
  if (run.result || run.loyalSweep || run.private.departurePower || activeBetrayerIds(run).length)
    return run
  return {
    ...run,
    phase: 'final-challenge',
    loyalSweep: {},
    immunityId: undefined,
    private: { ...run.private, nightShieldIds: [], nightShieldAwardIds: undefined },
  }
}

export function settleRun(run: Run, reason: Reason): Run {
  if (run.result || run.pendingChallengePrize) return run
  const active = fireVoterIds(run)
  const betrayers = activeBetrayerIds(run)
  const votes = run.fireVotes ?? []
  const take = reason === 'betrayers-only' && fireVerdict('betrayers-only', votes) !== 'share'
  const ids = take
    ? fireVerdict('betrayers-only', votes) === 'burn'
      ? []
      : votes.filter(({ choice }) => choice === 'banish').map(({ voterId }) => voterId)
    : betrayers.length
      ? betrayers
      : run.loyalSweep
        ? run.seats.filter(({ exit }) => !exit).map(({ id }) => id)
        : active
  const sequence = seededPickN(mulberry32(run.publicSeed ^ 50827), ids, ids.length)
  const share = ids.length ? Math.floor(run.pot / ids.length) : 0
  const remainder = ids.length ? run.pot % ids.length : 0
  const payouts = Object.fromEntries(sequence.map((id, i) => [id, share + Number(i < remainder)]))
  return {
    ...run,
    phase: 'settled',
    immunityId: undefined,
    private: { ...run.private, nightShieldIds: [], nightShieldAwardIds: undefined },
    result: {
      reason,
      winningRole: !ids.length ? 'none' : betrayers.length ? 'betrayer' : 'loyal',
      payouts,
    },
  }
}

function sharesWithBetrayers(run: Run, voterId: string, ids: readonly string[]) {
  const { deceptionComfort, loyalty, riskTolerance } = getSocialPersonality(voterId)
  const social = getSocialView(run, voterId)
  const allies = ids.filter((id) => id !== voterId)
  const bond =
    allies.reduce((sum, id) => sum + relationship(social, voterId, id).bond, 0) /
    Math.max(1, allies.length)
  const chance =
    0.58 +
    bond * 0.34 +
    (loyalty - 0.5) * 0.38 -
    (deceptionComfort - 0.5) * 0.34 -
    (riskTolerance - 0.5) * 0.26
  const roll = mulberry32(run.publicSeed ^ hashId(voterId) ^ Math.imul(run.day, 2749))()
  return roll < Math.max(0.08, Math.min(0.94, chance))
}

export function fireBallots(run: Run, humanChoice: EndVote['choice']): EndVote[] {
  const rules = fireRulesFor(run)
  const ids = fireVoterIds(run)
  return ids.map((voterId) => ({
    voterId,
    choice:
      rules === 'loyal-sweep'
        ? 'end'
        : voterId === run.humanId
          ? humanChoice
          : (
                rules === 'betrayers-only'
                  ? sharesWithBetrayers(run, voterId, ids)
                  : intendsToEnd(run, voterId)
              )
            ? 'end'
            : 'banish',
  }))
}

export function resolveEndVote(run: Run, token: CommandToken, votes: readonly EndVote[]): Run {
  if (
    run.pendingChallengePrize ||
    run.phase !== 'end-vote' ||
    !isCurrentCommand(run, token) ||
    run.result
  )
    return run
  const rules = fireRulesFor(run)
  const voting = new Set(fireVoterIds(run))
  const minimum = rules === 'betrayers-only' ? FINAL_SURVIVOR_COUNT : FINAL_SURVIVOR_COUNT + 1
  if (voting.size < minimum || voting.size > FINALE_CAST_SIZE || votes.length !== voting.size)
    return run
  if (
    votes.some(
      ({ voterId, choice }) =>
        !voting.delete(voterId) ||
        (choice !== 'end' && (choice !== 'banish' || rules === 'loyal-sweep'))
    )
  )
    return run
  const next = { ...run, revision: run.revision + 1, fireVotes: votes.map((vote) => ({ ...vote })) }
  if (rules === 'betrayers-only') return settleRun(next, 'betrayers-only')
  if (rules === 'loyal-sweep') return settleRun(next, 'last-betrayer')
  return fireVerdict(rules, votes) === 'end'
    ? settleRun(next, 'unanimous')
    : { ...next, phase: 'final-banishment' }
}
