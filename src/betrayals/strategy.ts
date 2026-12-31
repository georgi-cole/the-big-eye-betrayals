import { getCastlePersonality } from './characterPersonality.ts'
import { engagementRead } from './engagement.ts'
import { mulberry32 } from '../store/rng.ts'
import { confrontationBanishmentPressure } from './betrayerConfrontation.ts'
import { incidentPressure } from './intel.ts'
import { investigationPressure } from './investigationEvidence.ts'
import { publicCaseMemory } from './publicCaseMemory.ts'
import { nightShieldReads } from './nightShields.ts'
import {
  castleRoleFor,
  columbusReadingsFor,
  extrasenseReadingsFor,
  publicLoyalReturn,
} from './castleRoles.ts'
import { createCastleJudgment, type CastleJudgment } from './castleJudgment.ts'
import { getSocialView, hasAlliance, relationship } from './perception.ts'
import { hashId, viewFor } from './run.ts'
import type { Ballot, Phase, Role, Run, SocialEntry, TableArgument } from './run.ts'
import { conclaveMeetingHistory, isConclaveVoteAgenda } from './dayMeetings.ts'
import { liveTableDisruption, tableRevengeWeight } from './tableConsequences.ts'

type Perspective = {
  actorId: string
  role: Role
  teammates: readonly string[]
  day: number
  phase?: Phase
  seed: number
  ownConversations: readonly SocialEntry[]
  conclaveVoteMeetingId?: string
  publicTally: Readonly<Record<string, number>>
  revealedBallots?: readonly Ballot[]
  campaigns?: readonly TableArgument[]
  dawnClue?: string
  eligibleIds: readonly string[]
  evidence?: ReadonlyMap<string, number>
  publicMemory?: ReadonlyMap<string, number>
  tableRound?: number
  tablePressure?: ReadonlyMap<string, number>
  tableDebate?: {
    size: number
    focused?: true
    heard: ReadonlyMap<string, readonly TableArgument[]>
  }
  shieldReads?: ReturnType<typeof nightShieldReads>
  spokenReports?: ReadonlySet<string>
  socialJudgment?: () => CastleJudgment
  provisionalTarget?: string
  nightWitnesses?: readonly { speakerId: string; targetId: string }[]
  revealedBetrayer?: string
  finalePressure?: { id: string; strength: number }
  nightPitch?: { id: string; weight: number }
  confrontation?: { targetId: string; pressure: number }
  disengagement?: { targetId: string; pressure: number }
}

export function resolutionPerspective(
  run: Run,
  actorId: string,
  eligibleIds: readonly string[]
): Perspective {
  const view = viewFor(run, actorId)
  const publicTable = run.lastTable?.blind === false ? run.lastTable : undefined
  const morningExit = run.lastDawn?.day === run.day && run.lastDawn.eliminatedId
  const evidence = new Map(incidentPressure(run, actorId))
  for (const [id, weight] of investigationPressure(run, actorId)) {
    evidence.set(id, (evidence.get(id) ?? 0) + weight)
  }
  const reading = castleRoleFor(run, actorId)?.used
  const ownConversations = getSocialView(run, actorId)
  const roleCard = castleRoleFor(run, actorId)
  const addEvidence = (id: string, value: number) =>
    evidence.set(id, (evidence.get(id) ?? 0) + value)
  if (reading?.roleId === 'columbus') {
    // A clear group is more informative than a group containing an unknown number of Betrayers.
    for (const result of columbusReadingsFor(roleCard)) {
      const fade = Math.max(0, 1 - (run.day - result.day - 1) * 0.18)
      const weight = (result.hasBetrayer ? 0.09 : -0.32) * Math.min(1, fade)
      for (const id of result.guestIds) addEvidence(id, weight)
    }
  } else if (reading?.roleId === 'extrasense') {
    for (const result of extrasenseReadingsFor(roleCard)) {
      if (run.day > result.day + 2) continue
      const claimed = ownConversations.some(
        (entry) =>
          ((entry.kind === 'reveal-castle-role' &&
            entry.actorId === result.targetId &&
            entry.recipientId === actorId) ||
            (entry.kind === 'ask-special-role' &&
              entry.recipientId === result.targetId &&
              entry.actorId === actorId &&
              entry.roleClaim &&
              entry.roleClaim !== 'withheld' &&
              entry.roleClaim !== 'loyal')) &&
          entry.day <= result.day
      )
      if (!result.hasRole && claimed)
        addEvidence(result.targetId, run.ruleset === 'balanced-v2' ? 0.28 : 0.08)
      // Magical activity is a clue worth following, never a definitive alignment check.
      if (run.ruleset === 'balanced-v2' && result.recentActivity && !claimed)
        addEvidence(result.targetId, 0.07)
    }
  }
  // An Introvert spends quiet days studying already-public unexplained switches.
  if (run.ruleset === 'balanced-v2' && roleCard?.roleId === 'introvert') {
    const cases = run.lastTable?.blind === false ? (run.lastTable.campaigns ?? []) : []
    const ballots = run.lastTable?.firstBallots ?? run.lastTable?.revealedBallots ?? []
    for (const claim of cases) {
      const ballot = ballots.find(({ voterId }) => voterId === claim.speakerId)
      if (ballot && ballot.targetId !== claim.targetId) addEvidence(claim.speakerId, 0.12)
    }
  }
  // Shared readings only affect their recipient, and credibility fades with time.
  for (const { kind, actorId: speaker, recipientId, roleIntel: note, day } of ownConversations) {
    if (kind !== 'castle-role-intel' || recipientId !== actorId || !note || day < run.day - 2)
      continue
    const credibility = Math.max(
      0.05,
      0.24 + relationship(ownConversations, actorId, speaker).bond * 0.45
    )
    if (note.kind === 'survey')
      for (const id of note.guestIds)
        addEvidence(id, (note.hasBetrayer ? 0.12 : -0.46) * credibility)
    if (note.kind === 'reading' && note.recentActivity)
      addEvidence(note.targetId, 0.12 * credibility)
    if (note.kind === 'ward-saved') addEvidence(speaker, -0.13 * credibility)
  }
  if (
    reading?.roleId === 'diva' &&
    reading.day === run.day &&
    (reading.fact === 'ballot' ||
      reading.fact === 'no-shield' ||
      (run.ruleset === 'balanced-v2' && reading.fact === 'shield')) &&
    reading.subjectId
  ) {
    const opposed =
      reading.subjectId === actorId ||
      ownConversations.some(
        (entry) =>
          entry.kind === 'vote-plan' &&
          entry.accepted &&
          entry.day >= run.day - 2 &&
          entry.suspectId !== reading.subjectId &&
          ((entry.actorId === actorId && entry.recipientId === reading.targetId) ||
            (entry.actorId === reading.targetId && entry.recipientId === actorId))
      )
    if (opposed) evidence.set(reading.targetId, (evidence.get(reading.targetId) ?? 0) + 0.15)
  }
  const will = run.private.castleRoles?.find(({ used }) => used?.roleId === 'last-will')?.used
  if (will?.roleId === 'last-will') {
    const fade = run.ruleset === 'balanced-v2' ? Math.max(0.2, 1 - (run.day - will.day) * 0.12) : 1
    const weight = (will.allegiance === 'betrayer' ? 1.3 : -0.9) * fade
    evidence.set(will.targetId, (evidence.get(will.targetId) ?? 0) + weight)
  }
  if (run.ruleset === 'balanced-v2') {
    for (const id of eligibleIds) {
      const returned = publicLoyalReturn(run, id)
      if (returned) addEvidence(id, -0.55 * Math.max(0.1, 1 - (run.day - returned.day) * 0.15))
    }
    const kamikaze = run.private.castleRoles?.find(({ used }) => used?.roleId === 'kamikaze')?.used
    if (kamikaze?.roleId === 'kamikaze' && kamikaze.mark && run.day <= kamikaze.day + 2)
      addEvidence(kamikaze.targetId, 0.24)
  }
  const finale = run.dayFlow?.finale
  const finalVote = run.phase === 'final-banishment' || run.phase === 'end-vote'
  const honestMemory =
    finale && finalVote && run.seats.some(({ id, exit }) => id === finale.guestId && !exit)
  const skepticism = honestMemory ? getCastlePersonality(actorId).strategicCalculation : 0
  const bond = honestMemory ? relationship(run.social, actorId, run.humanId).bond : 0
  const confrontationPressure = confrontationBanishmentPressure(run, actorId)
  const disengagement = finalVote ? undefined : engagementRead(run, actorId)
  return {
    actorId,
    role: view.role ?? 'loyal',
    teammates: view.teammateIds,
    day: run.day,
    phase: run.phase,
    seed: run.publicSeed,
    eligibleIds,
    ownConversations,
    socialJudgment:
      run.options.castleRoles &&
      ownConversations.some(
        (entry) =>
          entry.day >= run.day - 2 &&
          (entry.kind === 'vote-plan' ||
            entry.kind === 'table-pressure' ||
            entry.kind === 'alliance' ||
            entry.kind === 'found-alliance')
      )
        ? () => createCastleJudgment(run, actorId, ownConversations)
        : undefined,
    conclaveVoteMeetingId:
      view.role === 'betrayer'
        ? conclaveMeetingHistory(run.social, run.humanId, run.day).latestVotePlan?.[0]
        : undefined,
    publicTally: publicTable?.tally ?? {},
    publicMemory:
      run.ruleset === 'balanced-v2' && view.role === 'loyal'
        ? publicCaseMemory(run, actorId)
        : undefined,
    revealedBallots: publicTable?.revealedBallots,
    campaigns: run.lastTable?.campaigns,
    dawnClue: morningExit
      ? publicTable?.revealedBallots?.find(({ voterId }) => voterId === morningExit)?.targetId
      : undefined,
    evidence,
    shieldReads: run.phase === 'night' ? nightShieldReads(run, actorId) : undefined,
    spokenReports: new Set(
      run.tableArguments?.flatMap(({ investigation }) =>
        investigation?.witness ? [investigation.reportId] : []
      )
    ),
    provisionalTarget: run.dayFlow?.provisional?.[actorId],
    nightWitnesses: run.lastTable?.witnesses,
    disengagement: disengagement && { targetId: run.humanId, pressure: disengagement.pressure },
    confrontation:
      confrontationPressure > 0
        ? { targetId: run.humanId, pressure: confrontationPressure }
        : undefined,
    revealedBetrayer: run.seats.find(
      ({ id, exit }) => id === run.lastTable?.banishedId && exit?.revealedRole === 'betrayer'
    )?.id,
    finalePressure: honestMemory
      ? {
          id: finale.guestId,
          strength:
            (finale.stance === 'doubt' ? 1 : -1) * (0.045 + bond * 0.11 + skepticism * 0.035),
        }
      : undefined,
  }
}

function privateSignals({
  actorId,
  day,
  ownConversations,
  spokenReports,
  conclaveVoteMeetingId,
}: Perspective) {
  const activePacts = new Map<string, SocialEntry>()
  const caseFor = new Map<string, number>()
  const caseAgainst = new Map<string, number>()
  const rumors = new Map<string, Set<string>>()
  const currentSuspicions = new Map<string, SocialEntry>()
  for (const entry of ownConversations) {
    if (
      entry.kind === 'share-suspicion' &&
      entry.reaction === 'landed' &&
      entry.recipientId === actorId &&
      entry.day >= day - 1
    )
      currentSuspicions.set(entry.day + ':' + entry.actorId, entry)
  }
  for (const entry of ownConversations) {
    const { suspectId, kind, recipientId, actorId: speaker } = entry
    if (!suspectId) continue
    const incoming = recipientId === actorId
    if (
      (incoming || speaker === actorId) &&
      kind === 'vote-plan' &&
      entry.day === day &&
      entry.accepted
    ) {
      activePacts.set(incoming ? speaker : recipientId, entry)
    }
    if (!incoming || entry.day < day - 1) continue
    if (kind === 'share-suspicion' && currentSuspicions.get(entry.day + ':' + speaker) !== entry)
      continue
    if (kind === 'sway-alliance' && entry.day === day && entry.reaction === 'landed')
      caseFor.set(suspectId, Math.max(caseFor.get(suspectId) ?? 0, 0.26))
    if (
      (kind === 'plan-diversion' ||
        (kind === 'secret-meeting' &&
          entry.meeting?.id === conclaveVoteMeetingId &&
          isConclaveVoteAgenda(entry.meeting?.agenda))) &&
      entry.day === day &&
      entry.accepted
    )
      caseFor.set(suspectId, Math.max(caseFor.get(suspectId) ?? 0, 0.34))
    if (kind === 'question' || (kind === 'share-suspicion' && entry.reaction === 'landed')) {
      const speakers = rumors.get(suspectId) ?? new Set<string>()
      speakers.add(speaker)
      rumors.set(suspectId, speakers)
    }
    if (entry.reaction !== 'landed') continue
    const today = entry.day === day
    // A theory remains one weak signal even if it travels through several guests.
    if (kind === 'share-suspicion') {
      caseFor.set(suspectId, Math.max(caseFor.get(suspectId) ?? 0, today ? 0.2 : 0.1))
    } else if (kind === 'defend-guest') {
      caseAgainst.set(suspectId, Math.max(caseAgainst.get(suspectId) ?? 0, today ? 0.2 : 0.1))
    }
  }

  const pactSupport = new Map<string, number>()
  for (const [peerId, { suspectId, witnessReportId, pledgeResult }] of activePacts) {
    if (!suspectId || pledgeResult || (witnessReportId && !spokenReports?.has(witnessReportId)))
      continue
    const { reliability } = relationship(ownConversations, actorId, peerId)
    const weight =
      (hasAlliance(ownConversations, actorId, peerId) ? 0.64 : 0.48) + reliability * 0.25
    pactSupport.set(suspectId, Math.min(0.85, (pactSupport.get(suspectId) ?? 0) + weight))
  }
  return { caseFor, caseAgainst, rumors, pactSupport }
}

type TargetContext = 'case' | 'table' | 'night'

function currentTableRead(perspective: Perspective, id: string) {
  const { tableDebate, ownConversations, actorId } = perspective
  const strongestBySpeaker = new Map<string, number>()
  let allySupport = 0
  let defense = 0
  for (const { speakerId, stance, tone, basis } of tableDebate?.heard.get(id) ?? []) {
    if (speakerId === actorId) continue
    if (stance === 'defend') {
      defense = Math.max(defense, hasAlliance(ownConversations, actorId, speakerId) ? 0.35 : 0.2)
      continue
    }
    const weight =
      stance === 'question' ? 0.3 : tone === 'forceful' || basis !== 'impression' ? 1 : 0.7
    strongestBySpeaker.set(speakerId, Math.max(strongestBySpeaker.get(speakerId) ?? 0, weight))
    if (hasAlliance(ownConversations, actorId, speakerId))
      allySupport = Math.max(allySupport, weight)
  }
  const voices = [...strongestBySpeaker.values()]
  const lead = Math.max(0, ...voices)
  const agreement = Math.min(1.6, voices.reduce((sum, weight) => sum + weight, 0) - lead)
  return { lead, agreement, allySupport, defense }
}

function scoreChoice(
  perspective: Perspective,
  id: string,
  context: TargetContext,
  signals: ReturnType<typeof privateSignals>
): number {
  const { actorId, day, role, seed, teammates, publicTally, ownConversations } = perspective
  const roundSalt =
    context === 'table' && perspective.tableRound ? Math.imul(perspective.tableRound, 229) : 0
  const random = mulberry32(seed ^ Math.imul(day, 1021) ^ hashId(actorId + ':' + id) ^ roundSalt)
  const { bond } = relationship(ownConversations, actorId, id)
  const personality = getCastlePersonality(actorId)
  // In a larger table there are more competing impressions, and a shared lead matters more.
  const crowdedTable =
    context === 'table' && perspective.tableDebate
      ? Math.min(1, Math.max(0, (perspective.tableDebate.size - 7) / 9))
      : 0
  // A focused discussion gives the room common evidence to weigh. Seeded
  // temperament still breaks close calls, but an unsupported hunch is weaker.
  const evidenceLed = perspective.publicMemory !== undefined
  const uncertainty =
    random() *
    (evidenceLed && context !== 'night'
      ? 0.33 - crowdedTable * 0.04
      : perspective.tableDebate?.focused
        ? 0.34 - crowdedTable * 0.04
        : 0.64 - crowdedTable * 0.1)
  const publicHeat = Math.min(0.55, (publicTally[id] ?? 0) / 12) * (1 - crowdedTable * 0.35)
  if (context === 'night') {
    const rivalVote = perspective.revealedBallots?.find(({ voterId }) => voterId === id)?.targetId
    const againstUs = (targetId?: string) =>
      targetId === actorId || (targetId !== undefined && teammates.includes(targetId))
    const ledCase = perspective.campaigns?.some(
      (claim) => claim.speakerId === id && againstUs(claim.targetId)
    )
    const wasWitness = perspective.nightWitnesses?.some(
      ({ speakerId, targetId }) =>
        speakerId === id && (againstUs(targetId) || targetId === perspective.revealedBetrayer)
    )
    const threat = wasWitness ? 0.64 : ledCase ? 0.56 : againstUs(rivalVote) ? 0.34 : 0
    const obvious = ledCase ? threat * personality.strategicCalculation * 0.24 : 0
    const read = perspective.shieldReads?.get(id)
    const confidence = read?.conflicting ? 0.5 : 1
    const shieldRisk = read ? Math.max(0, read.protected - read.exposed * 0.65) : 0
    const opportunity = read ? Math.max(0, read.exposed - read.protected) : 0
    const roleThreat = ownConversations.reduce((weight, entry) => {
      if (entry.recipientId !== actorId || entry.day < day - 1) return weight
      if (entry.kind === 'reveal-castle-role' && entry.actorId === id) return Math.max(weight, 0.23)
      if (entry.kind === 'castle-role-rumor' && entry.suspectId === id)
        return Math.max(weight, 0.12)
      return weight
    }, 0)
    return (
      uncertainty -
      bond * 0.62 -
      publicHeat * 0.6 +
      threat +
      roleThreat * personality.strategicCalculation +
      (perspective.nightPitch?.id === id ? perspective.nightPitch.weight : 0) -
      obvious +
      confidence * (opportunity * 0.22 - shieldRisk * (1.07 - personality.riskTolerance * 0.38))
    )
  }

  const publicArgument = perspective.tablePressure?.get(id) ?? 0
  const privateCase = (signals.caseFor.get(id) ?? 0) - (signals.caseAgainst.get(id) ?? 0)
  const weightOfCase =
    Math.max(0, privateCase, publicArgument) + Math.min(0, privateCase, publicArgument)
  const evidence =
    ((perspective.evidence?.get(id) ?? 0) + (perspective.publicMemory?.get(id) ?? 0)) *
    (0.86 + 0.36 * personality.strategicCalculation)
  const dawnClue = perspective.dawnClue === id ? 0.08 : 0
  const suspicion = evidence + weightOfCase + dawnClue
  const teammateCost =
    role === 'betrayer' && teammates.includes(id)
      ? Math.max(
          0.15,
          0.48 + personality.loyalty * 0.36 - (publicHeat + Math.max(0, suspicion)) * 0.52
        )
      : 0
  const revenge = tableRevengeWeight(ownConversations, seed, day, id, actorId)
  const confrontation =
    perspective.confrontation?.targetId === id ? perspective.confrontation.pressure : 0
  const disruption =
    context === 'table' && perspective.phase === 'round-table'
      ? liveTableDisruption(ownConversations, day, id, actorId)
      : 0
  const read =
    uncertainty +
    suspicion +
    revenge +
    confrontation +
    disruption +
    (perspective.disengagement?.targetId === id ? perspective.disengagement.pressure : 0) -
    teammateCost -
    bond * (0.22 + personality.loyalty * 0.28)
  if (context === 'case') return read

  const rumorSupport = Math.min(0.16, (signals.rumors.get(id)?.size ?? 0) * 0.065)
  const momentum =
    (publicHeat + rumorSupport) *
    (0.7 + (1 - personality.riskTolerance) * 0.4) *
    (evidenceLed ? (suspicion >= 0.12 ? 0.65 : 0.3) : 1)
  const pact = perspective.phase === 'final-banishment' ? 0 : (signals.pactSupport.get(id) ?? 0)
  const danger = Math.min(1, (publicTally[actorId] ?? 0) / 4)
  const viability = Math.min(1, momentum + pact + Math.max(0, suspicion))
  const selfPreservation = viability * danger * (0.12 + 0.23 * personality.strategicCalculation)
  const provisional =
    perspective.phase === 'round-table' && perspective.provisionalTarget === id ? 0.07 : 0
  const finale = perspective.finalePressure?.id === id ? perspective.finalePressure.strength : 0
  let currentPressure = 0
  if (perspective.tableDebate) {
    const current = currentTableRead(perspective, id)
    const underFire = currentTableRead(perspective, actorId)
    const independent = (personality.assertiveness + personality.riskTolerance) / 2
    const alliance = hasAlliance(ownConversations, actorId, id) ? 0.11 * personality.loyalty : 0
    const trustedCase = current.allySupport * (0.08 + 0.13 * personality.loyalty)
    const socialMomentum =
      current.lead * (0.04 + crowdedTable * 0.07 + (perspective.tableDebate.focused ? 0.07 : 0)) +
      current.agreement *
        (0.08 + crowdedTable * 0.06 + (perspective.tableDebate.focused ? 0.04 : 0)) *
        (1 - independent * 0.45) -
      current.defense * 0.14
    const viableAlternative = Math.min(
      1,
      Math.max(0, momentum + socialMomentum * 2.2 + current.lead * 0.34)
    )
    const immediateDanger = Math.min(
      1,
      Math.max(0, underFire.lead * 0.35 + underFire.agreement * 0.5 - underFire.defense)
    )
    const defensiveVote =
      viableAlternative * immediateDanger * (0.1 + personality.strategicCalculation * 0.25)
    currentPressure = socialMomentum + trustedCase + defensiveVote - alliance
  }
  return (
    read +
    momentum +
    pact * (evidenceLed ? 0.78 : 1) +
    selfPreservation +
    provisional +
    finale +
    currentPressure -
    bond * 0.22
  )
}

export function rankedTargets(perspective: Perspective, context: TargetContext): string[] {
  const signals = privateSignals(perspective)
  const ranked = perspective.eligibleIds.map((id) => ({
    id,
    score: scoreChoice(perspective, id, context, signals),
  }))
  ranked.sort((left, right) => right.score - left.score || left.id.localeCompare(right.id))
  const ids = ranked.map(({ id }) => id)
  const best = ranked[0]?.score
  if (context !== 'table' || !perspective.socialJudgment || best === undefined) return ids
  // Social loyalties and snap judgments can break a close call. Strong cases keep their lead.
  const close = ranked.filter(({ score }) => best - score <= 0.17)
  if (close.length < 2) return ids
  const vote = perspective.socialJudgment().closeVote(close.map(({ id }) => id))
  return vote ? [vote, ...ids.filter((id) => id !== vote)] : ids
}

export function chooseTarget(perspective: Perspective, context: TargetContext): string | undefined {
  return rankedTargets(perspective, context)[0]
}

/** Finale decisions need the best case the guest can actually make. */
export function strongestCase(perspective: Perspective) {
  const signals = privateSignals(perspective)
  return Math.max(
    0,
    ...perspective.eligibleIds.map(
      (id) =>
        (perspective.evidence?.get(id) ?? 0) +
        (perspective.publicMemory?.get(id) ?? 0) +
        (signals.caseFor.get(id) ?? 0) -
        (signals.caseAgainst.get(id) ?? 0) +
        (perspective.dawnClue === id ? 0.08 : 0) +
        (perspective.finalePressure?.id === id ? perspective.finalePressure.strength : 0)
    )
  )
}
