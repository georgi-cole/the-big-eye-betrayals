import { createCastleJudgment } from './castleJudgment.ts'
import type { CastleJudgment } from './castleJudgment.ts'
import {
  castleRoleFor,
  columbusGroupSize,
  columbusReadingsFor,
  extrasenseReadingsFor,
  MAYOR_LAST_DAY,
  type NightPower,
} from './castleRoles.ts'
import { mediumReturnOpinion } from './mediumReturnOpinion.ts'
import { doctorRequestPriority } from './roleCoordination.ts'
import { eligibleBanishmentTargets } from './run.ts'
import type { Run } from './run.ts'

function livingGuests(run: Run) {
  return run.seats.flatMap(({ id, exit }) => (exit ? [] : [id]))
}

export function aiDoctorTarget(run: Run, doctorId: string, ids: readonly string[]) {
  const judgment = createCastleJudgment(run, doctorId)
  const { traits, pressure, roll, standBy } = judgment
  const candidates = judgment.rank('doctor', ids).filter(({ risk }) => risk !== 'protected')
  const knownRequest = judgment.entries
    .filter(
      ({ kind, day, recipientId }) =>
        kind === 'request-doctor-ward' && day === run.day && recipientId === doctorId
    )
    .at(-1)
  const emergency = candidates.find(
    ({ id, risk, provedCase }) =>
      risk === 'exposed' && (id === doctorId || (provedCase && traits.strategicCalculation >= 0.8))
  )
  if (emergency && (pressure || roll('doctor:protect-the-case') < 0.75)) return emergency.id
  if (knownRequest?.suspectId && standBy(knownRequest.actorId)) {
    const requested = candidates.find(({ id }) => id === knownRequest.suspectId)
    if (
      requested &&
      (requested.risk === 'exposed' || doctorRequestPriority(run, doctorId, requested.id) >= 0.23)
    )
      return requested.id
  }
  const plan = [...judgment.entries]
    .reverse()
    .find(
      ({ day, actorId, roleIntel }) =>
        day === run.day && actorId === doctorId && roleIntel?.kind === 'ward-plan'
    )?.roleIntel
  if (plan?.kind === 'ward-plan') {
    const planned = candidates.find(({ id, risk }) => id === plan.targetId && risk === 'exposed')
    if (planned) return planned.id
  }
  return candidates[0]?.id
}

export function aiExtrasenseTarget(run: Run, actorId: string, ids: readonly string[]) {
  const judgment = createCastleJudgment(run, actorId)
  const readings = extrasenseReadingsFor(castleRoleFor(run, actorId))
  const candidates = judgment
    .rank('extrasense', ids)
    .filter((guest) => guest.evidence !== 'verified')
  const recheck = candidates.find(
    ({ id, evidence }) =>
      evidence === 'witness' &&
      readings.some(
        (reading) => reading.targetId === id && !reading.hasRole && reading.day < run.day - 1
      )
  )
  return (
    recheck?.id ??
    candidates.find(
      ({ id }) => !readings.some((reading) => reading.targetId === id && reading.day >= run.day - 2)
    )?.id ??
    candidates[0]?.id
  )
}

export function aiDivaTarget(run: Run, actorId: string, ids: readonly string[]) {
  const judgment = createCastleJudgment(run, actorId)
  const candidates = judgment.rank('diva', ids)
  const unsettledPact = candidates.find(
    ({ id, unreliable, bond }) =>
      (unreliable || bond === 'pact') &&
      judgment.entries.some(
        ({ kind, day, accepted, actorId: speaker, recipientId }) =>
          kind === 'vote-plan' &&
          day >= run.day - 2 &&
          accepted &&
          ((speaker === id && recipientId === actorId) ||
            (speaker === actorId && recipientId === id))
      )
  )
  return unsettledPact?.id ?? candidates[0]?.id
}

export function aiSurveyGroup(run: Run, actorId: string, ids: readonly string[]) {
  const judgment = createCastleJudgment(run, actorId)
  const [lead, ...rest] = judgment.rank('columbus', ids)
  const size = columbusGroupSize(run)
  if (!lead || rest.length < size - 1) return
  const anchors = [...rest]
    .reverse()
    .filter((guest) => guest.verifiedLoyal || judgment.standBy(guest.id))
  const additionalLead = rest.find((guest) => guest.evidence === 'witness' && !guest.close)
  const preferred =
    judgment.mood === 'afraid' || judgment.traits.riskTolerance < 0.53
      ? anchors
      : [...(additionalLead ? [additionalLead] : []), ...anchors]
  const previous = columbusReadingsFor(castleRoleFor(run, actorId))[0]
  if (previous?.hasBetrayer && run.ruleset === 'balanced-v2') {
    // Substitute cleared or trusted anchors rather than spend the second check identically.
    const revisited = rest.find(({ id }) => previous.guestIds.includes(id) && id !== lead.id)
    if (revisited) preferred.unshift(revisited)
  }
  return [...new Set([lead, ...preferred, ...[...rest].reverse()])]
    .slice(0, size)
    .map(({ id }) => id)
}

export function aiMediumTarget(run: Run, actorId: string, ids: readonly string[]) {
  const judgment = createCastleJudgment(run, actorId)
  const { targetId, reason } = mediumReturnOpinion(run, actorId, ids, judgment)
  const late = livingGuests(run).length <= 12
  if (targetId && (reason.kind !== 'only' || late || judgment.traits.riskTolerance > 0.74))
    return targetId
  if (late && judgment.mood === 'afraid') return judgment.rank('medium', ids)[0]?.id
}

export function aiDepartureTarget(
  run: Run,
  actorId: string,
  ids: readonly string[],
  role: 'last-will' | 'kamikaze'
) {
  const judgment = createCastleJudgment(run, actorId)
  const candidates = judgment.rank(role, ids)
  if (role === 'last-will')
    return candidates.find(
      ({ verifiedLoyal, evidence }) => !verifiedLoyal && evidence !== 'verified'
    )?.id
  const alive = candidates.filter(({ risk }) => risk !== 'protected')
  const liable = alive.find(
    ({ evidence, close }) => evidence === 'verified' || (!close && evidence === 'witness')
  )
  if (liable) return liable.id
  // A grieving guest may retaliate or follow the strongest suspicion. A calmer guest may pass.
  const hot = judgment.mood === 'wounded' || judgment.mood === 'afraid'
  const personal = alive.find(({ attackedMe, close }) => attackedMe && !close)
  if (hot && personal && judgment.roll('kamikaze:grudge') < judgment.traits.emotionalReactivity)
    return personal.id
  const lead = alive.find(({ evidence, close }) => !close && evidence === 'lead')
  if (lead && judgment.roll('kamikaze:hunch') < (hot ? 0.58 : judgment.traits.riskTolerance * 0.38))
    return lead.id
}

function alliesInDanger(judgment: CastleJudgment, ids: readonly string[]) {
  return ids.filter((id) => judgment.standBy(id) && judgment.read(id).risk === 'exposed')
}

export function aiWitchOrRedirect(run: Run, actorId: string, power: NightPower) {
  const judgment = createCastleJudgment(run, actorId)
  const { traits, pressure, roll, mood, read } = judgment
  const living = livingGuests(run)
  const mine = read(actorId)
  const allies = alliesInDanger(judgment, living)
  const exposed = living.some((id) => read(id).risk === 'exposed' && read(id).provedCase)
  const selfInDanger = mine.risk === 'exposed' && !mine.underScrutiny
  if (power === 'illusionist' && allies.length >= 2 && !selfInDanger && traits.riskTolerance < 0.55)
    return false
  if (selfInDanger || allies.length) {
    if (power === 'good-witch' || mood === 'afraid' || traits.riskTolerance >= 0.65) return true
    return roll(power + ':friend') < 0.5
  }
  if (power === 'good-witch' && exposed && traits.strategicCalculation >= 0.7)
    return roll(power + ':case') < 0.68
  const late = living.length <= 11
  return roll(power + ':uncertain') < (late ? 0.37 : pressure ? 0.16 : 0.06)
}

export function darkAngelShieldRecipients(run: Run, actorId: string, ids: readonly string[]) {
  const judgment = createCastleJudgment(run, actorId)
  if (!judgment.read(actorId).confronted && !judgment.pressure) return ids
  return ids.filter(
    (id) =>
      judgment.traits.loyalty >= 0.75 &&
      judgment.standBy(id) &&
      judgment.read(id).risk === 'exposed'
  )
}

export function aiChangeOfHeart(run: Run, actorId: string) {
  const judgment = createCastleJudgment(run, actorId)
  const defended = judgment.entries.some(
    ({ kind, day, recipientId, actorId: peer, tablePressure }) =>
      kind === 'table-pressure' &&
      day >= run.day - 2 &&
      recipientId === actorId &&
      tablePressure === 'defense' &&
      judgment.standBy(peer)
  )
  const confidants = livingGuests(run).filter((id) => judgment.standBy(id))
  if (defended && judgment.traits.loyalty >= 0.68 && !judgment.brokenPact) return false
  if (judgment.pressure && (judgment.brokenPact || !confidants.length))
    return judgment.roll('change-of-heart:self-preservation') < 0.87
  if (confidants.length && judgment.traits.loyalty >= 0.68 && judgment.mood !== 'wounded')
    return judgment.roll('change-of-heart:my-people') < 0.13
  return (
    judgment.roll('change-of-heart:chance') <
    (judgment.mood === 'wounded' || judgment.traits.riskTolerance > 0.68 ? 0.69 : 0.37)
  )
}

export function aiFatiguedTrial(run: Run, actorId: string): 'immunity' | 'safety' {
  const judgment = createCastleJudgment(run, actorId)
  const self = judgment.read(actorId)
  if (judgment.pressure) return 'immunity'
  if (self.risk === 'exposed') return 'safety'
  return judgment.roll('fatigued:quiet') < (judgment.traits.riskTolerance > 0.58 ? 0.48 : 0.65)
    ? 'safety'
    : 'immunity'
}

export function aiMayorDouble(run: Run, actorId: string, targetId: string) {
  const judgment = createCastleJudgment(run, actorId)
  const target = judgment.read(targetId)
  const contested = livingGuests(run).filter((id) => judgment.read(id).underScrutiny).length > 1
  if (judgment.pressure && judgment.mood === 'afraid' && (contested || target.underScrutiny))
    return true
  if (target.close && target.evidence !== 'verified') return false
  if (target.underScrutiny && contested)
    return (
      target.evidence === 'witness' ||
      target.evidence === 'verified' ||
      judgment.roll('mayor:split') < judgment.traits.riskTolerance
    )
  const deadline = run.day >= MAYOR_LAST_DAY - 1 || livingGuests(run).length <= 11
  return judgment.roll('mayor:time-left') < (deadline ? 0.64 : 0.1)
}

export function aiBadWitchDelay(run: Run, actorId: string) {
  const judgment = createCastleJudgment(run, actorId)
  const threatened = livingGuests(run)
    .map(judgment.read)
    .filter((guest) => guest.underScrutiny && (guest.teammate || guest.id === actorId))
  if (
    judgment.pressure ||
    threatened.some(({ evidence }) => evidence === 'verified' || evidence === 'witness')
  )
    return true
  if (threatened.length)
    return judgment.roll('bad-witch:teammate') < (judgment.mood === 'loyal' ? 0.85 : 0.6)
  return judgment.roll('bad-witch:uncertain') < 0.08
}

export function aiAlphaDouble(run: Run, actorId: string, targetId: string, fracturesTie: boolean) {
  const judgment = createCastleJudgment(run, actorId)
  const guest = judgment.read(targetId)
  if (guest.risk === 'protected' && judgment.mood !== 'afraid') return false
  return (
    fracturesTie ||
    (!guest.close && (guest.confronted || guest.provedCase !== undefined)) ||
    judgment.roll('alpha:take-charge') < judgment.traits.assertiveness
  )
}

export function aiPoliticianOrder(run: Run, actorId: string) {
  const judgment = createCastleJudgment(run, actorId)
  const [target] = judgment.rank('politician', eligibleBanishmentTargets(run, actorId), 'vote')
  if (!target || (target.close && target.evidence !== 'verified')) return
  const contested = livingGuests(run).filter((id) => judgment.read(id).underScrutiny).length >= 2
  if (
    !judgment.pressure &&
    !contested &&
    target.evidence !== 'verified' &&
    judgment.roll('politician:wait') >= (run.day >= 7 ? 0.65 : 0.25)
  )
    return
  const possible = livingGuests(run).filter(
    (id) => id !== actorId && eligibleBanishmentTargets(run, id).includes(target.id)
  )
  const [voter] = judgment.rank('politician', possible)
  if (voter) return { voterId: voter.id, targetId: target.id }
}
