import { finishOpeningBoundary, openingTableProtected } from './firstSeasonOpening.ts'
import { getSocialPersonality } from '../social/socialPersonalityBank.ts'
import { activeConfrontation } from './betrayerConfrontation.ts'
import { mulberry32, seededPick, seededPickN } from '../store/rng.ts'
import {
  MAX_TABLE_INTERACTIONS,
  MAX_TABLE_ROUNDS,
  eligibleBanishmentTargets,
  hashId,
  isCurrentCommand,
  isLiveConnectionRequestId,
  isLiveTableReaction,
  ROUND_TABLE_DISCUSSION_MINUTES,
} from './run.ts'
import type {
  Ballot,
  CaseReview,
  CommandToken,
  LiveTableReaction,
  Run,
  TableArgument,
  TableReceipt,
  TableSway,
} from './run.ts'
import { openLoyalSweep, settleRun } from './settlement.ts'
import { fireRulesFor } from './fireRules.ts'
import { argumentBasis, hearArgument, relationship, trackRecord } from './perception.ts'
import { getSocialView, latestPublicCover, settleVotePacts } from './social.ts'
import { chooseTarget, resolutionPerspective } from './strategy.ts'
import { activeLead, canPresentEvidence, evidenceSpeech, voluntaryWitness } from './intel.ts'
import { tableDialogue } from './tableDialogue.ts'
import { specificTableObservation, tableObservation } from './tableObservations.ts'
import {
  canPresentInvestigation,
  investigationSpeech,
  publicCaseWeight,
} from './investigationEvidence.ts'
import {
  archiveInvestigationVotes,
  formatInvestigationMessage,
  guestName,
} from './investigationRecords.ts'
import { FINALE_CAST_SIZE, FINAL_SURVIVOR_COUNT } from './seasonPhases.ts'
import { openCastleMoment } from './castleLife.ts'
import {
  castleRoleFor,
  eligibleCastleRole,
  passCastleRole,
  recordCastleRoleUse,
  refundCanceledTablePowers,
  spendCastleRole,
} from './castleRoles.ts'
import {
  afterCastleDeparture,
  politicianOrder,
  roleTableOpen,
  unsealSecretBetrayer,
} from './castleRoleEvents.ts'
import { aiBadWitchDelay, aiMayorDouble } from './castleRoleDecisions.ts'
import { liveTableArguments, rememberOpenBallot, rememberTableSpeech } from './tableConsequences.ts'
import { fulfillRoleStrategy } from './roleStrategyEffects.ts'

export type { Ballot } from './run.ts'

type TableSpeech = { speakerId: string; targetId: string; argument: string; verb?: string }

const TABLE_BATCH_SIZE = 4
const MAIN_TABLE_CASES = 2
const MAX_SUPPLEMENTARY_ARGUMENTS = 4

export function canVoteAtTable(run: Run, id: string): boolean {
  return (
    (run.phase === 'round-table' || run.phase === 'final-banishment') &&
    run.seats.some((seat) => seat.id === id && !seat.exit)
  )
}

export function tableTargets(run: Run, voterId: string): string[] {
  if (!canVoteAtTable(run, voterId)) return []
  const order = politicianOrder(run, voterId)
  return order && !openingTableProtected(run, order.targetId)
    ? [order.targetId]
    : eligibleBanishmentTargets(run, voterId)
}

/** A Politician may direct a ballot, never a guest's speech. */
export function tableDiscussionTargets(run: Run, actorId: string): string[] {
  return canVoteAtTable(run, actorId) ? eligibleBanishmentTargets(run, actorId) : []
}

function cancelTable(run: Run, witchId: string): Run {
  const card = castleRoleFor(run, witchId)
  if (!card || !roleTableOpen(run) || !eligibleCastleRole(run, witchId, 'bad-witch')) return run
  const used = recordCastleRoleUse(refundCanceledTablePowers(run), card, {
    roleId: 'bad-witch',
    day: run.day,
  })
  const next: Run = {
    ...used,
    revision: used.revision + 1,
    phase: used.dayFlow?.castleDay ? 'cocktail' : 'night',
    tableArguments: undefined,
    tableSway: undefined,
    tableDeadline: undefined,
    tableRound: undefined,
    tableFirstBallots: undefined,
  }
  const resolved = finishOpeningBoundary(next, 'tableResolved')
  return resolved.phase === 'cocktail' ? openCastleMoment(resolved, 'cocktail') : resolved
}

export function sleepRoundTable(run: Run, token: CommandToken): Run {
  if (
    !isCurrentCommand(run, token) ||
    run.presentation?.length ||
    tableDiscussionTimedOut(run, Date.now())
  )
    return run
  return cancelTable(run, run.humanId)
}

export function tableRoundNumber(run: Run): number {
  return run.tableRound ?? (run.runoffIds ? 2 : 1)
}

export function tableDiscussionOpen(run: Run): boolean {
  return (
    run.phase === 'round-table' && !run.runoffIds && !run.tableCount && run.tableSway === undefined
  )
}

export function startTableDiscussionClock(run: Run, token: CommandToken, now: number): Run {
  if (
    !isCurrentCommand(run, token) ||
    !tableDiscussionOpen(run) ||
    run.presentation?.length ||
    run.tableDeadline !== undefined
  )
    return run
  return {
    ...run,
    revision: run.revision + 1,
    tableDeadline: now + ROUND_TABLE_DISCUSSION_MINUTES * 60_000,
    ...(run.ruleset === 'balanced-v2' && { tableArguments: argumentsAtTable(run) }),
  }
}

export function tableDiscussionTimedOut(run: Pick<Run, 'tableDeadline'>, now: number) {
  return run.tableDeadline !== undefined && now >= run.tableDeadline
}

function mayorBallotOpen(run: Run): boolean {
  return run.phase === 'round-table' && tableRoundNumber(run) === 1 && !run.tableCount
}

export function mayorChoiceFor(run: Run, actorId: string | null): boolean {
  return Boolean(
    actorId &&
    actorId === run.humanId &&
    mayorBallotOpen(run) &&
    !tableDiscussionOpen(run) &&
    eligibleCastleRole(run, actorId, 'mayor') &&
    castleRoleFor(run, actorId)?.passedDay !== run.day &&
    tableTargets(run, actorId).length
  )
}

export function resolveMayorChoice(run: Run, token: CommandToken, use: boolean): Run {
  if (!isCurrentCommand(run, token) || !mayorChoiceFor(run, run.humanId)) return run
  return use
    ? spendCastleRole(run, run.humanId, { roleId: 'mayor' })
    : passCastleRole(run, run.humanId)
}

function prepareMayorBallot(run: Run, ballots: readonly Ballot[]): Run {
  if (!mayorBallotOpen(run)) return run
  const mayor = ballots.find(
    ({ voterId }) => voterId !== run.humanId && eligibleCastleRole(run, voterId, 'mayor')
  )
  if (!mayor) return run
  const { voterId, targetId } = mayor
  return aiMayorDouble(run, voterId, targetId)
    ? spendCastleRole(run, voterId, { roleId: 'mayor' })
    : run
}

function tallyBallots(ballots: readonly Ballot[]) {
  const tallied = new Map<string, number>()
  for (const { targetId, weight = 1 } of ballots) {
    tallied.set(targetId, (tallied.get(targetId) ?? 0) + weight)
  }
  return tallied
}

function makeArgument(run: Run, speakerId: string, choice: TableSway): TableArgument {
  return {
    ...choice,
    speakerId,
    basis: tableObservation(run, speakerId, choice.targetId)
      ? 'record'
      : argumentBasis(run, getSocialView(run, speakerId), speakerId, choice.targetId),
  }
}

function nextTableBatch(
  run: Run,
  heard: readonly TableArgument[] = [],
  limit = TABLE_BATCH_SIZE
): TableArgument[] {
  const random = mulberry32(run.publicSeed ^ Math.imul(run.day, 349))
  const witness = voluntaryWitness(run)
  const order = run.seats
    .filter(({ id, exit }) => !exit && id !== run.humanId && id !== witness?.speakerId)
    .map(({ id }) => ({
      id,
      initiative:
        random() + getSocialPersonality(id).assertiveness * 0.44 + trackRecord(run, id) * 0.5,
    }))
    .sort((left, right) => right.initiative - left.initiative)
  const argumentsSoFar = [...heard]
  if (
    witness &&
    witness.speakerId !== run.humanId &&
    !heard.some(({ speakerId }) => speakerId === witness.speakerId)
  ) {
    argumentsSoFar.push(witness)
  }
  const delivery = run.dayFlow?.delivery
  const deliveredAccount = run.investigation?.reports.find(({ id }) => id === delivery?.reportId)
  if (
    delivery?.kind === 'account' &&
    delivery.guestId !== run.humanId &&
    deliveredAccount &&
    !argumentsSoFar.some(({ speakerId }) => speakerId === delivery.guestId) &&
    tableDiscussionTargets(run, delivery.guestId).includes(deliveredAccount.guestId)
  ) {
    argumentsSoFar.push({
      speakerId: delivery.guestId,
      targetId: deliveredAccount.guestId,
      tone: 'careful',
      basis: 'conversation',
      investigation: { reportId: deliveredAccount.id },
    })
  }
  const waiting = new Set(
    order
      .map(({ id }) => id)
      .filter((id) => !argumentsSoFar.some(({ speakerId }) => speakerId === id))
  )
  while (waiting.size && argumentsSoFar.length < heard.length + limit) {
    const last = argumentsSoFar.at(-1)
    const calledOut =
      last &&
      !last.stance &&
      !last.exchange &&
      waiting.has(last.targetId) &&
      tableDiscussionTargets(run, last.targetId).includes(last.speakerId)
    // Give the person named a turn to cross-check the case. They are still choosing
    // their own ballot, and a human only speaks through their own chosen actions.
    const reply = calledOut && (last.tone === 'forceful' || last.basis !== 'impression')
    const covering =
      last && !last.stance && last.targetId === run.humanId
        ? [...waiting].find(
            (guestId) =>
              guestId !== last.speakerId &&
              latestPublicCover(run.social, last.targetId, guestId, run.day) === 'arrange-cover' &&
              activeConfrontation(run, guestId)?.outcome !== 'retaliates' &&
              tableDiscussionTargets(run, guestId).includes(last.targetId) &&
              hearArgument(run, guestId, last) < 0.2
          )
        : undefined
    const id = reply ? last.targetId : (covering ?? waiting.values().next().value)
    if (!id) break
    waiting.delete(id)
    const eligible = tableDiscussionTargets(run, id)
    if (reply) {
      argumentsSoFar.push(
        makeArgument(run, id, {
          targetId: last.speakerId,
          tone: last.tone,
          stance: 'question',
        })
      )
      continue
    }

    const conversations = getSocialView(run, id)
    if (last && !last.stance && eligible.includes(last.targetId)) {
      const { bond } = relationship(conversations, id, last.targetId)
      const cover = latestPublicCover(conversations, last.targetId, id, run.day)
      const refusesCover =
        cover === 'keep-distance' ||
        (last.targetId === run.humanId && activeConfrontation(run, id)?.outcome === 'retaliates')
      if (
        id === covering ||
        (!refusesCover && bond >= 0.24 && hearArgument(run, id, last) < 0.13)
      ) {
        argumentsSoFar.push(
          makeArgument(run, id, {
            targetId: last.targetId,
            tone: 'careful',
            stance: 'defend',
          })
        )
        continue
      }
    }
    const perspective = resolutionPerspective(run, id, eligible)
    let targetId = chooseTarget(perspective, 'case')
    if (!targetId) continue
    const personality = getSocialPersonality(id)
    const looksForRecord = mulberry32(run.publicSeed ^ hashId(id) ^ Math.imul(run.day, 5081))()
    if (
      !specificTableObservation(tableObservation(run, id, targetId)) &&
      !(
        run.ruleset === 'balanced-v2' &&
        (perspective.evidence?.get(targetId) ?? 0) +
          (perspective.publicMemory?.get(targetId) ?? 0) >
          0.1
      ) &&
      looksForRecord < 0.28 + personality.strategicCalculation * 0.27
    ) {
      const openQuestions = eligible.filter(
        (candidateId) =>
          specificTableObservation(tableObservation(run, id, candidateId)) &&
          !argumentsSoFar.some((argument) => argument.targetId === candidateId && !argument.stance)
      )
      if (openQuestions.length) {
        targetId = chooseTarget({ ...perspective, eligibleIds: openQuestions }, 'case') ?? targetId
      }
    }
    const argument = makeArgument(run, id, { targetId, tone: 'careful' })
    const hasLead = argumentsSoFar.some((claim) => claim.targetId === targetId && !claim.stance)
    const wantsToLead =
      !hasLead && (argument.basis !== 'impression' || random() < personality.assertiveness * 0.65)
    if (!wantsToLead) argument.stance = 'question'
    else if (random() < personality.publicConflictComfort * 0.44) argument.tone = 'forceful'
    argumentsSoFar.push(argument)
  }
  return argumentsSoFar.slice(heard.length)
}

/** Guest statements are built once from their own knowledge. The room nominates
 * two main cases, each with a response and a second voice where possible. */
function focusedTableBriefing(run: Run): TableArgument[] {
  const active = run.seats.filter(({ exit }) => !exit)
  const proposed = nextTableBatch(run, [], active.length - 1)
  const strength = (argument: TableArgument) =>
    argument.investigation || argument.evidence
      ? 3.2
      : (argument.basis === 'record' ? 1.65 : argument.basis === 'conversation' ? 1.25 : 0.8) *
        (argument.stance === 'question' ? 0.65 : 1)
  const weight = new Map<string, number>()
  for (const argument of proposed) {
    if (argument.stance === 'defend') continue
    weight.set(argument.targetId, (weight.get(argument.targetId) ?? 0) + strength(argument))
  }
  // Agreed witnesses and actual delivered accounts must be heard, even when
  // an existing vote theory has drawn more interest.
  const testimonies = proposed.filter(({ evidence, investigation }) => evidence || investigation)
  const focusIds = [...new Set(testimonies.map(({ targetId }) => targetId))]
  for (const [id] of [...weight].sort(
    ([left, a], [right, b]) => b - a || left.localeCompare(right)
  )) {
    if (focusIds.length >= MAIN_TABLE_CASES) break
    if (!focusIds.includes(id)) focusIds.push(id)
  }
  const main: TableArgument[] = []
  const spoken = new Set<string>()
  const add = (argument: TableArgument) => {
    spoken.add(argument.speakerId)
    main.push({ ...argument, briefing: 'main' })
  }
  // Public case statements precede questions/rebuttals. Every speaker keeps
  // their original position, including those who challenge the majority.
  for (const id of focusIds.slice(0, MAIN_TABLE_CASES)) {
    const group = proposed.filter((argument) => argument.targetId === id)
    const leads = group
      .filter(({ stance }) => stance !== 'defend')
      .sort((a, b) => strength(b) - strength(a))
    const leader =
      leads.find(({ speakerId, stance }) => !spoken.has(speakerId) && !stance) ??
      leads.find(({ speakerId }) => !spoken.has(speakerId))
    if (leader) {
      // A guest who raises a question is opening a case, but still does not
      // need to pretend they have evidence. Their uncertainty stays explicit.
      add(leader)
    }
    const witness = group.find(
      ({ speakerId, evidence, investigation }) =>
        !spoken.has(speakerId) && Boolean(evidence || investigation)
    )
    if (witness) add(witness)
    const counter = group.find(
      ({ speakerId, stance }) => !spoken.has(speakerId) && stance === 'defend'
    )
    const supportingQuestion =
      counter ??
      group
        .filter(({ speakerId, stance }) => !spoken.has(speakerId) && stance === 'question')
        .sort((a, b) => strength(b) - strength(a))[0]
    if (supportingQuestion) add(supportingQuestion)
  }
  // If a case has only one voice, invite a different guest to ask for a
  // reason. Don't invent another accusation or disclose private knowledge.
  for (const focusId of focusIds.slice(0, MAIN_TABLE_CASES)) {
    if (main.length >= 5 || main.filter(({ targetId }) => targetId === focusId).length >= 2)
      continue
    const questioner = proposed.find(
      ({ speakerId }) =>
        !spoken.has(speakerId) &&
        !focusIds.includes(speakerId) &&
        tableDiscussionTargets(run, speakerId).includes(focusId)
    )
    if (questioner)
      add(
        makeArgument(run, questioner.speakerId, {
          targetId: focusId,
          tone: 'careful',
          stance: 'question',
        })
      )
  }
  // A scheduled testimony cannot be dropped. Remaining guests who are
  // already speaking about a main case form the optional, read-only record.
  for (const witness of testimonies) {
    if (!spoken.has(witness.speakerId)) add(witness)
  }
  const other = proposed
    .filter(({ speakerId, targetId }) => !spoken.has(speakerId) && focusIds.includes(targetId))
    .slice(0, MAX_SUPPLEMENTARY_ARGUMENTS)
    .map((argument): TableArgument => ({ ...argument, briefing: 'other' }))
  return [...main, ...other]
}

function argumentsAtTable(run: Run): TableArgument[] {
  if (run.tableArguments) return run.tableArguments
  if (run.phase !== 'round-table' || run.runoffIds) return []
  const opening = run.ruleset === 'balanced-v2' ? focusedTableBriefing(run) : nextTableBatch(run)
  return run.tableSway ? [...opening, makeArgument(run, run.humanId, run.tableSway)] : opening
}

export function tableMainTopics(run: Run): string[] {
  return [
    ...new Set(
      argumentsAtTable(run)
        .filter(({ briefing, stance }) => briefing === 'main' && stance !== 'defend')
        .map(({ targetId }) => targetId)
    ),
  ].slice(0, MAIN_TABLE_CASES)
}

export function tableInteractions(run: Run): number {
  return run.tableArguments?.filter(({ exchange }) => exchange).length ?? 0
}

export function tableChoiceUsed(run: Run, choice: TableSway): boolean {
  return Boolean(
    run.tableArguments?.some(
      ({ exchange, targetId, tone, stance, evidence, investigation }) =>
        exchange &&
        targetId === choice.targetId &&
        tone === choice.tone &&
        stance === choice.stance &&
        evidence === choice.evidence &&
        investigation?.reportId === choice.investigation?.reportId
    )
  )
}

export function moreTableGuests(run: Run): boolean {
  if (run.ruleset === 'balanced-v2')
    return argumentsAtTable(run).some(({ briefing }) => briefing === 'other')
  const heard = new Set(argumentsAtTable(run).map(({ speakerId }) => speakerId))
  return run.seats.some(
    ({ id, exit }) =>
      id !== run.humanId && !exit && !heard.has(id) && tableDiscussionTargets(run, id).length
  )
}

export function listenToTable(run: Run, token: CommandToken): Run {
  // Choosing how much to read cannot introduce new positions or change a ballot.
  if (run.ruleset === 'balanced-v2') return run
  if (
    !isCurrentCommand(run, token) ||
    !tableDiscussionOpen(run) ||
    tableDiscussionTimedOut(run, Date.now())
  )
    return run
  const heard = argumentsAtTable(run)
  const next = nextTableBatch(run, heard)
  return next.length
    ? { ...run, revision: run.revision + 1, tableArguments: [...heard, ...next] }
    : run
}

export function recordTableExchange(run: Run, token: CommandToken, choice: TableSway): Run {
  if (tableInteractions(run) >= MAX_TABLE_INTERACTIONS || tableChoiceUsed(run, choice)) return run
  return updateDiscussion(run, token, choice, true)
}

export function recordTableSway(run: Run, token: CommandToken, choice: TableSway | null): Run {
  return updateDiscussion(run, token, choice, false)
}

export function recordLiveTableReaction(
  run: Run,
  token: CommandToken,
  exchange: {
    requestId: string
    reaction: LiveTableReaction
    responderId: string
    targetId?: string
  },
  now: number
): Run {
  const { requestId, reaction, responderId, targetId } = exchange
  const audience = run.seats.filter(({ exit }) => !exit).map(({ id }) => id)
  const recipientId = targetId ?? responderId
  if (
    !isCurrentCommand(run, token) ||
    !tableDiscussionOpen(run) ||
    tableDiscussionTimedOut(run, now) ||
    run.presentation?.length ||
    !audience.includes(run.humanId) ||
    !audience.includes(responderId) ||
    !audience.includes(recipientId) ||
    responderId === run.humanId ||
    recipientId === run.humanId ||
    !isLiveConnectionRequestId(requestId) ||
    !isLiveTableReaction(reaction) ||
    (!targetId && reaction === 'challenging') ||
    run.social.some(({ liveTable }) => liveTable?.requestId === requestId)
  )
    return run
  return {
    ...run,
    revision: run.revision + 1,
    tableArguments: argumentsAtTable(run),
    social: [
      ...run.social,
      {
        kind: 'live-table',
        day: run.day,
        actorId: run.humanId,
        recipientId,
        liveTable: { requestId, reaction, ...(targetId && { directed: true as const }) },
      },
    ],
  }
}

function updateDiscussion(
  run: Run,
  token: CommandToken,
  choice: TableSway | null,
  keepOpen: boolean
): Run {
  if (!isCurrentCommand(run, token) || !tableDiscussionOpen(run)) return run
  if (
    choice &&
    (tableDiscussionTimedOut(run, Date.now()) ||
      !tableDiscussionTargets(run, run.humanId).includes(choice.targetId) ||
      (choice.tone !== 'careful' && choice.tone !== 'forceful') ||
      (choice.stance !== undefined && choice.stance !== 'question' && choice.stance !== 'defend') ||
      (choice.evidence !== undefined &&
        (choice.stance !== undefined ||
          !canPresentEvidence(run, choice.targetId, choice.evidence))) ||
      (choice.investigation !== undefined &&
        (choice.stance !== undefined ||
          choice.evidence !== undefined ||
          !canPresentInvestigation(run, choice.targetId, choice.investigation))))
  )
    return run

  const tableArguments = [...argumentsAtTable(run)]
  const lead = activeLead(run)
  let social = run.social
  if (choice) {
    const argument = makeArgument(run, run.humanId, choice)
    if (keepOpen) argument.exchange = true
    tableArguments.push(argument)
    social = rememberTableSpeech(run, argument)
    if (argument.evidence === 'name-source' && lead) {
      // Naming a private source can strain that relationship. It changes no one's role evidence.
      social = [
        ...social,
        {
          day: run.day,
          actorId: argument.speakerId,
          recipientId: lead.sourceId,
          kind: 'share-suspicion',
          suspectId: argument.targetId,
          reaction: 'backfired',
        },
      ]
    }
    if (argument.investigation?.named) {
      const source = run.investigation?.reports.find(
        ({ id }) => id === argument.investigation?.reportId
      )?.speakerId
      if (source && source !== run.humanId)
        social = [
          ...social,
          {
            day: run.day,
            actorId: run.humanId,
            recipientId: source,
            kind: 'share-suspicion',
            suspectId: argument.targetId,
            reaction: 'backfired',
          },
        ]
    }
  }

  return {
    ...run,
    revision: run.revision + 1,
    tableArguments,
    tableSway: keepOpen ? undefined : choice ? { ...choice } : null,
    tableDeadline: keepOpen ? run.tableDeadline : undefined,
    social,
  }
}

/** The room can converge on a name, but echoes of the same case add no evidence. */
export function tableArgumentPressure(
  run: Run,
  voterId: string,
  statements: readonly TableArgument[]
): ReadonlyMap<string, number> {
  const supporting = new Map<string, number>()
  const opposing = new Map<string, number>()
  for (const argument of statements) {
    if (argument.evidence) continue // The incident is scored once through the witness logic.
    const effect = argument.investigation
      ? publicCaseWeight(run, voterId, argument)
      : hearArgument(run, voterId, argument)
    if (effect > 0) {
      supporting.set(argument.targetId, Math.max(effect, supporting.get(argument.targetId) ?? 0))
    } else if (effect < 0) {
      opposing.set(argument.targetId, Math.min(effect, opposing.get(argument.targetId) ?? 0))
    }
  }
  return new Map(
    [...new Set([...supporting.keys(), ...opposing.keys()])].map((id) => [
      id,
      (supporting.get(id) ?? 0) + (opposing.get(id) ?? 0),
    ])
  )
}

export function tableDiscussion(
  run: Run,
  t = formatInvestigationMessage,
  view: 'main' | 'other' | 'all' = 'main'
): TableSpeech[] {
  const tableArguments = argumentsAtTable(run)
  const ordinary = tableDialogue(run, tableArguments, t).values()
  return tableArguments.flatMap((argument): TableSpeech[] => {
    const visible =
      view === 'all' ||
      (view === 'other' ? argument.briefing === 'other' : argument.briefing !== 'other')
    if (argument.evidence) {
      if (!visible) return []
      const testimony = evidenceSpeech({ ...run, tableArguments: [argument] }, t)
      if (argument.speakerId === run.humanId) {
        const [denial, ...exchange] = testimony
        return denial ? [...exchange, denial] : []
      }
      return testimony.filter(({ speakerId }) => speakerId === argument.speakerId)
    }
    if (argument.investigation) {
      if (!visible) return []
      const testimony = investigationSpeech(run, [argument], t)
      if (argument.speakerId === run.humanId) return testimony
      const [opening, ...responses] = testimony
      return opening
        ? [
            opening,
            ...responses.flatMap((response) =>
              response.speakerId === run.humanId
                ? []
                : [{ ...response, targetId: opening.speakerId, verb: 'replies to' }]
            ),
          ]
        : []
    }
    const turn = ordinary.next().value
    if (!turn || !visible) return []
    const { reply, ...speech } = turn
    return reply ? [speech, reply] : [speech]
  })
}

export function tableSwayResponse(run: Run, t = formatInvestigationMessage): string | undefined {
  if (!run.tableSway) return
  const tableArguments = argumentsAtTable(run)
  if (run.tableSway.evidence) {
    return evidenceSpeech({ ...run, tableArguments }, t).at(-1)?.argument
  }
  if (run.tableSway.investigation) {
    const exchange = investigationSpeech(run, tableArguments, t)
    if (run.tableSway.investigation.witness && exchange[1]) {
      const testimony = exchange[1]
      return `${guestName(run.seats, testimony.speakerId)}: “${testimony.argument}”`
    }
    return exchange.at(-1)?.argument
  }
  const claim = [...tableArguments].reverse().find(({ speakerId }) => speakerId === run.humanId)
  if (!claim) return
  if (claim.stance === 'question')
    return t('You ask the room for a reason. Guests weigh what they have heard.')
  const support = run.seats.filter(
    ({ id, exit }) => !exit && Math.abs(hearArgument(run, id, claim)) >= 0.12
  ).length
  if (support >= 3) {
    return claim.stance === 'defend'
      ? t('Several guests are less sure they want to vote for them.')
      : t('Several guests give your case a second look.')
  }
  if (support > 0) return t('A few guests hear you out. The rest are still weighing the case.')
  return t('The room wants a stronger reason before changing its mind.')
}

export function buildTableBallots(run: Run, humanTarget?: string): Ballot[] {
  const tableArguments = argumentsAtTable(run)
  const positionsAtTable =
    run.phase === 'round-table' ? [...tableArguments, ...liveTableArguments(run)] : tableArguments
  // The debate can move tonight's ballot, but personal fallout affects later votes.
  const debate = {
    ...run,
    social: run.social.filter((entry) => entry.kind !== 'table-pressure' || entry.day < run.day),
    tableArguments,
  }
  // Only spoken positions can create momentum. The count reveals the sealed ballots later.
  const heard = new Map<string, TableArgument[]>()
  for (const statement of positionsAtTable) {
    if (statement.evidence || statement.investigation) continue
    const { targetId } = statement
    const positions = heard.get(targetId) ?? []
    positions.push(statement)
    heard.set(targetId, positions)
  }
  const tableDebate =
    run.phase === 'round-table' && !run.runoffIds
      ? {
          size: run.seats.filter(({ exit }) => !exit).length,
          heard,
          ...(run.ruleset === 'balanced-v2' && { focused: true as const }),
        }
      : undefined
  return run.seats.flatMap(({ id: voterId }) => {
    const eligible = tableTargets(run, voterId)
    if (!eligible.length) return []
    const targetId =
      voterId === run.humanId
        ? humanTarget
        : chooseTarget(
            {
              ...resolutionPerspective(debate, voterId, eligible),
              tableRound: run.runoffIds ? tableRoundNumber(run) : undefined,
              tablePressure: tableArgumentPressure(debate, voterId, positionsAtTable),
              tableDebate,
            },
            'table'
          )
    return targetId && eligible.includes(targetId) ? [{ voterId, targetId }] : []
  })
}

function reviewCases(
  run: Run,
  claims: readonly TableArgument[],
  targetId: string,
  role: 'loyal' | 'betrayer'
): CaseReview[] {
  const reviewed = new Set<string>()
  const result = role === 'betrayer' ? 'caught' : 'missed'
  const reviews: CaseReview[] = []
  for (const claim of claims) {
    if (
      claim.targetId !== targetId ||
      (result === 'missed' && claim.tone !== 'forceful') ||
      reviewed.has(claim.speakerId)
    )
      continue
    reviewed.add(claim.speakerId)
    reviews.push({ day: run.day, speakerId: claim.speakerId, targetId, result })
  }
  return [...(run.caseReviews ?? []).filter(({ day }) => day > run.day - 5), ...reviews]
}

export function tableLeaderboard(ballots: readonly Ballot[], limit = 5) {
  const tallied = tallyBallots(ballots)
  const ranked = [...tallied].sort(
    ([leftId, left], [rightId, right]) => right - left || leftId.localeCompare(rightId)
  )
  const rows: { id: string; votes: number }[] = []
  for (let start = 0; start < ranked.length; ) {
    const votes = ranked[start][1]
    let end = start + 1
    while (ranked[end]?.[1] === votes) end++
    if (end > limit) return { rows, hiddenTie: { size: end - start, position: start + 1 } }
    for (const [id, count] of ranked.slice(start, end)) rows.push({ id, votes: count })
    if (end === limit) break
    start = end
  }
  return { rows, hiddenTie: undefined }
}

export function resolveTable(run: Run, token: CommandToken, ballots: readonly Ballot[]): Run {
  if (
    !isCurrentCommand(run, token) ||
    run.tableCount ||
    mayorChoiceFor(run, run.humanId) ||
    (run.dayFlow &&
      run.phase === 'round-table' &&
      run.tableSway === undefined &&
      canVoteAtTable(run, run.humanId)) ||
    (run.phase !== 'round-table' && run.phase !== 'final-banishment')
  )
    return run
  const eligible = new Map(
    run.seats.map(({ id }) => [id, tableTargets(run, id)] as const).filter(([, ids]) => ids.length)
  )
  if (eligible.size !== ballots.length) return run
  for (const { voterId, targetId } of ballots) {
    if (!eligible.get(voterId)?.includes(targetId)) return run
    eligible.delete(voterId)
  }
  const witch = run.private.castleRoles?.find(({ roleId }) => roleId === 'bad-witch')
  if (
    witch &&
    witch.guestId !== run.humanId &&
    eligibleCastleRole(run, witch.guestId, 'bad-witch') &&
    aiBadWitchDelay(run, witch.guestId)
  ) {
    const cancelled = cancelTable(run, witch.guestId)
    if (cancelled !== run) return cancelled
  }
  let votingRun = prepareMayorBallot(run, ballots)
  const countedBallots = ballots.map(({ voterId, targetId }): Ballot => {
    const use = mayorBallotOpen(votingRun) ? castleRoleFor(votingRun, voterId)?.used : undefined
    return use?.roleId === 'mayor' && use.day === run.day
      ? { voterId, targetId, weight: 2 }
      : { voterId, targetId }
  })
  const tallied = tallyBallots(countedBallots)
  const topCount = Math.max(0, ...tallied.values())
  const tied = [...tallied.keys()].filter((id) => tallied.get(id) === topCount).sort()
  if (tied.length === 0) return run

  const boosted = countedBallots.find(({ voterId, weight }) => voterId === run.humanId && weight)
  if (boosted)
    votingRun = fulfillRoleStrategy(votingRun, run.humanId, {
      kind: 'mayor-ballot',
      targetId: boosted.targetId,
    })
  const order = castleRoleFor(run, run.humanId)?.used
  if (
    order?.roleId === 'politician' &&
    politicianOrder(run, order.voterId) === order &&
    countedBallots.some(
      ({ voterId, targetId }) => voterId === order.voterId && targetId === order.targetId
    )
  )
    votingRun = fulfillRoleStrategy(votingRun, run.humanId, {
      kind: 'politician-direct',
      targetId: order.voterId,
    })

  const tableArguments = argumentsAtTable(run)
  const revision = votingRun.revision + 1
  const round = tableRoundNumber(run)
  const drawSalt =
    run.ruleset === 'balanced-v2'
      ? Math.imul(round, 7919) ^ (run.finalBanishments?.length ?? 0)
      : revision
  const random = mulberry32(run.publicSeed ^ Math.imul(run.day, 547) ^ drawSalt)
  const tableCount = {
    round,
    ballots: seededPickN(random, countedBallots, countedBallots.length),
    tiedIds: tied.length > 1 ? tied : [],
  }
  if (tied.length > 1 && round < MAX_TABLE_ROUNDS) {
    return {
      ...votingRun,
      revision,
      runoffIds: tied,
      tableCount,
      tableArguments,
      tableFirstBallots: round === 1 ? tableCount.ballots : run.tableFirstBallots,
      tableDeadline: undefined,
    }
  }

  const receipt: TableReceipt = {
    banishedId: seededPick(random, tied),
    blind: run.phase === 'final-banishment',
    tally: Object.fromEntries(tallied),
    tiedByDraw: tied.length > 1,
  }
  return {
    ...votingRun,
    phase: 'table-reveal',
    revision,
    runoffIds: undefined,
    tableCount,
    tableArguments,
    tableFirstBallots: round === 1 ? tableCount.ballots : run.tableFirstBallots,
    tableDeadline: undefined,
    private: { ...votingRun.private, pendingTable: receipt },
  }
}

export function advanceTableRound(run: Run, token: CommandToken): Run {
  const count = run.tableCount
  if (
    !isCurrentCommand(run, token) ||
    !run.runoffIds ||
    !count ||
    count.tiedIds.length < 2 ||
    count.round >= MAX_TABLE_ROUNDS ||
    (run.phase !== 'round-table' && run.phase !== 'final-banishment')
  ) {
    return run
  }
  return {
    ...run,
    revision: run.revision + 1,
    tableRound: count.round + 1,
    social:
      run.phase === 'round-table'
        ? rememberOpenBallot(
            run,
            count.round === 1 ? settleVotePacts(run, count.ballots) : run.social,
            count.ballots
          )
        : run.social,
    tableCount: undefined,
  }
}

export function revealTable(run: Run, token: CommandToken): Run {
  const outcome = run.private.pendingTable
  if (run.phase !== 'table-reveal' || !isCurrentCommand(run, token) || !outcome) return run
  const seats = run.seats.map((seat) => {
    if (seat.id !== outcome.banishedId) return seat
    const revealedRole = run.private.betrayers.includes(seat.id) ? 'betrayer' : 'loyal'
    return {
      ...seat,
      exit: {
        cause: 'banished' as const,
        day: run.day,
        revealedRole: outcome.blind ? undefined : (revealedRole as 'betrayer' | 'loyal'),
      },
    }
  })
  const active = seats.filter(({ exit }) => !exit)
  const phase = outcome.blind
    ? 'end-vote'
    : active.length === FINALE_CAST_SIZE
      ? 'final-challenge'
      : run.dayFlow?.castleDay
        ? 'cocktail'
        : 'night'
  const continuingTonight = phase === 'cocktail' || phase === 'night'
  const revealedRole = seats.find(({ id }) => id === outcome.banishedId)?.exit?.revealedRole
  const campaigns = (run.tableArguments ?? []).filter(
    ({ stance, evidence }) => !stance && !evidence
  )
  const witnesses = (run.tableArguments ?? []).flatMap(({ targetId, investigation }) => {
    if (!investigation?.witness) return []
    const speakerId = run.investigation?.reports.find(
      ({ id }) => id === investigation.reportId
    )?.speakerId
    return speakerId ? [{ speakerId, targetId }] : []
  })
  const defenses = (run.tableArguments ?? []).flatMap(({ speakerId, targetId, stance }) =>
    stance === 'defend' ? [{ speakerId, targetId }] : []
  )
  const revealed: Run = {
    ...run,
    phase,
    revision: run.revision + 1,
    seats,
    lastTable: {
      ...outcome,
      revealedBallots: run.tableCount?.ballots,
      firstBallots: outcome.blind
        ? undefined
        : (run.tableFirstBallots ??
          (run.tableCount?.round === 1 ? run.tableCount.ballots : undefined)),
      campaigns,
      witnesses,
      defenses,
    },
    investigation: archiveInvestigationVotes(
      run,
      outcome.blind,
      run.tableCount?.ballots,
      run.tableFirstBallots ?? (run.tableCount?.round === 1 ? run.tableCount.ballots : undefined)
    ),
    caseReviews: revealedRole
      ? reviewCases(run, campaigns, outcome.banishedId, revealedRole)
      : run.caseReviews,
    social: outcome.blind
      ? run.social
      : rememberOpenBallot(
          run,
          (run.tableArguments ?? [])
            .filter(
              ({ speakerId, evidence, investigation }) =>
                speakerId !== run.humanId && !evidence && !investigation
            )
            .reduce(
              (social, argument) => rememberTableSpeech({ ...run, social }, argument),
              run.tableCount?.round === 1
                ? settleVotePacts(run, run.tableCount.ballots)
                : run.social
            ),
          run.tableCount?.ballots
        ),
    ...(outcome.blind &&
      run.ruleset === 'balanced-v2' && {
        finalBanishments: [...(run.finalBanishments ?? []), outcome.banishedId],
        dayFlow: run.dayFlow && { ...run.dayFlow, finale: undefined },
      }),
    tableRound: undefined,
    tableCount: undefined,
    tableFirstBallots: undefined,
    tableSway: undefined,
    tableDeadline: undefined,
    tableArguments: undefined,
    immunityId: continuingTonight ? run.immunityId : undefined,
    private: {
      ...run.private,
      pendingTable: undefined,
      nightShieldIds: continuingTonight
        ? run.private.nightShieldIds.filter((id) => id !== outcome.banishedId)
        : [],
      nightShieldAwardIds: continuingTonight ? run.private.nightShieldAwardIds : undefined,
    },
  }
  if (
    outcome.blind &&
    active.length === FINAL_SURVIVOR_COUNT &&
    fireRulesFor(revealed) !== 'betrayers-only'
  )
    return settleRun(revealed, 'final-two')
  const afterDeparture = unsealSecretBetrayer(
    afterCastleDeparture(run, revealed, outcome.banishedId)
  )
  const resolved = finishOpeningBoundary(afterDeparture, 'tableResolved')
  const next = outcome.blind ? resolved : openLoyalSweep(resolved)
  return next.phase === 'cocktail' ? openCastleMoment(next, 'cocktail') : next
}
