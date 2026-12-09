import { mulberry32 } from '../store/rng.ts'
import type { CastleRoleId } from './castleRoles.ts'
import { getCastlePersonality } from './characterPersonality.ts'
import { investigationPressure } from './investigationEvidence.ts'
import { nightShieldReads } from './nightShields.ts'
import { getSocialView, hasAlliance, hasPersonalAlliance, relationship } from './perception.ts'
import { hashId, viewFor } from './run.ts'
import type { Run } from './run.ts'

type Goal =
  | 'protect'
  | 'investigate'
  | 'return'
  | 'vote'
  | 'retaliate'
  | 'influence'
  | 'remove'
  | 'confide'
type Mood = 'wounded' | 'afraid' | 'loyal' | 'pragmatic'
type Bond = 'self' | 'pact' | 'ally' | 'close' | 'strained' | 'new'
type Risk = 'protected' | 'exposed' | 'unclear'

const roleGoals = {
  'secret-betrayer': 'remove',
  doctor: 'protect',
  medium: 'return',
  extrasense: 'investigate',
  mayor: 'vote',
  'last-will': 'investigate',
  cursed: 'remove',
  'alpha-betrayer': 'remove',
  'bad-witch': 'protect',
  'good-witch': 'protect',
  illusionist: 'protect',
  kamikaze: 'retaliate',
  columbus: 'investigate',
  introvert: 'confide',
  fatigued: 'protect',
  diva: 'investigate',
  politician: 'influence',
  'dark-angel': 'protect',
  'change-of-heart': 'protect',
} satisfies Record<CastleRoleId, Goal>

function guestRelationship(
  entries: ReturnType<typeof getSocialView>,
  observerId: string,
  id: string
): { bond: Bond; unreliable: boolean } {
  if (id === observerId) return { bond: 'self', unreliable: false }
  const { bond, reliability } = relationship(entries, observerId, id)
  const pact = hasPersonalAlliance(entries, observerId, id)
  const unreliable = reliability <= -0.13
  if (bond < -0.08 || (unreliable && bond < 0.3)) return { bond: 'strained', unreliable }
  if (pact) return { bond: 'pact', unreliable }
  if (hasAlliance(entries, observerId, id)) return { bond: 'ally', unreliable }
  return { bond: bond >= 0.24 ? 'close' : 'new', unreliable }
}

export function createCastleJudgment(
  run: Run,
  observerId: string,
  entries = getSocialView(run, observerId)
) {
  const view = viewFor(run, observerId)
  const recent = entries.filter(({ day }) => day >= run.day - 2)
  const traits = getCastlePersonality(observerId)
  const table = run.lastTable
  const tally = table?.blind === false ? table.tally : undefined
  const shields = new Set(view.knownNightShieldIds)
  const reports = nightShieldReads(run, observerId)
  const firsthand = investigationPressure(run, observerId)
  const teammates = new Set(view.teammateIds)
  const roll = (topic: string) =>
    mulberry32(run.publicSeed ^ Math.imul(run.day, 8941) ^ hashId(observerId + ':' + topic))()
  const will = run.private.castleRoles?.find(({ used }) => used?.roleId === 'last-will')?.used
  const memory = new Map<string, ReturnType<typeof assess>>()
  const connections = new Map<string, ReturnType<typeof guestRelationship>>()

  function connection(id: string) {
    const saved = connections.get(id)
    if (saved) return saved
    const next = guestRelationship(entries, observerId, id)
    connections.set(id, next)
    return next
  }

  function isClose(id: string) {
    const { bond } = connection(id)
    return bond === 'close' || bond === 'ally' || bond === 'pact'
  }

  function assess(id: string) {
    const { bond, unreliable } = connection(id)
    const close = isClose(id)
    const publicBetrayer =
      run.seats.find((seat) => seat.id === id)?.exit?.revealedRole === 'betrayer'
    const verifiedEnemy = Boolean(
      publicBetrayer ||
      (will?.roleId === 'last-will' && will.targetId === id && will.allegiance === 'betrayer')
    )
    const verifiedLoyal =
      will?.roleId === 'last-will' &&
      will.targetId === id &&
      will.allegiance === 'loyal' &&
      will.day >= run.day - 1
    const attacks = recent.filter(
      ({ kind, tablePressure, actorId }) =>
        kind === 'table-pressure' &&
        actorId === id &&
        tablePressure !== 'defense' &&
        tablePressure !== 'question'
    )
    const attackedMe = attacks.some(({ recipientId }) => recipientId === observerId)
    const attackedAlly = attacks.some(({ recipientId }) => isClose(recipientId))
    const backedAlly =
      Boolean(
        table?.defenses?.some(({ speakerId, targetId }) => speakerId === id && isClose(targetId))
      ) ||
      recent.some(
        ({ kind, tablePressure, actorId, recipientId }) =>
          kind === 'table-pressure' &&
          tablePressure === 'defense' &&
          actorId === id &&
          isClose(recipientId)
      )
    const confronted =
      attacks.some(({ tablePressure }) => tablePressure !== 'ballot') ||
      Boolean(table?.campaigns?.some(({ speakerId, stance }) => speakerId === id && !stance))
    const underScrutiny =
      (tally?.[id] ?? 0) >= 2 ||
      Boolean(
        table?.campaigns?.some(({ targetId, stance }) => targetId === id && stance !== 'defend')
      ) ||
      recent.some(
        ({ kind, tablePressure, recipientId }) =>
          kind === 'table-pressure' && recipientId === id && tablePressure === 'campaign'
      )
    const provedCase = run.caseReviews
      ?.filter(
        ({ day, speakerId, result }) =>
          day >= run.day - 4 && speakerId === id && result === 'caught'
      )
      .at(-1)
    const publicWitness = Boolean(table?.witnesses?.some(({ targetId }) => targetId === id))
    const firsthandConcern = (firsthand.get(id) ?? 0) >= 0.05
    const direct = recent
      .filter(
        (entry) =>
          entry.suspectId === id &&
          (entry.kind === 'share-suspicion' ||
            entry.kind === 'vote-plan' ||
            entry.kind === 'question') &&
          (entry.actorId === observerId || entry.recipientId === observerId)
      )
      .at(-1)
    const source = direct && (direct.actorId === observerId ? direct.recipientId : direct.actorId)
    const credibleLead =
      source !== undefined &&
      !connection(source).unreliable &&
      connection(source).bond !== 'strained'
    const evidence = verifiedEnemy
      ? 'verified'
      : firsthandConcern || publicWitness
        ? 'witness'
        : (underScrutiny || credibleLead) && !verifiedLoyal
          ? 'lead'
          : 'thin'
    const share = reports.get(id)
    const knownProtected =
      id === run.immunityId ||
      shields.has(id) ||
      Boolean(share?.witnessedGift && !share.conflicting)
    const risk: Risk = knownProtected
      ? 'protected'
      : (share?.firsthand && share.exposed > 0 && !share.conflicting) ||
          confronted ||
          Boolean(provedCase)
        ? 'exposed'
        : 'unclear'
    return {
      id,
      bond,
      close,
      unreliable,
      evidence,
      provedCase,
      attackedMe,
      confronted,
      underScrutiny,
      credibleLead,
      verifiedLoyal,
      risk,
      attackedAlly,
      backedAlly,
      teammate: teammates.has(id),
    }
  }

  function read(id: string) {
    const cached = memory.get(id)
    if (cached) return cached
    const next = assess(id)
    memory.set(id, next)
    return next
  }

  const me = read(observerId)
  const brokenPact = recent.some((entry) => {
    const { actorId, recipientId, pledgeResult } = entry
    if (
      (actorId !== observerId && recipientId !== observerId) ||
      !pledgeResult ||
      pledgeResult === 'void'
    )
      return false
    return actorId === observerId ? !pledgeResult.recipient : !pledgeResult.actor
  })
  const pressure =
    me.underScrutiny ||
    recent.some(
      ({ kind, recipientId, tablePressure }) =>
        kind === 'table-pressure' &&
        recipientId === observerId &&
        (tablePressure === 'campaign' || tablePressure === 'press')
    )
  const hurt =
    brokenPact || run.seats.some(({ id, exit }) => exit?.day === run.day - 1 && read(id).close)
  const mood: Mood =
    hurt && traits.emotionalReactivity > 0.46 && roll('temper') > traits.forgiveness * 0.55
      ? 'wounded'
      : pressure && (traits.riskTolerance < 0.55 || roll('pressure') < traits.emotionalReactivity)
        ? 'afraid'
        : traits.loyalty >= 0.69
          ? 'loyal'
          : 'pragmatic'

  function rank(roleId: CastleRoleId, ids: readonly string[], goal: Goal = roleGoals[roleId]) {
    const candidates = ids.map(read)
    type Guest = (typeof candidates)[number]
    type Preference = (guest: Guest) => boolean
    const verified: Preference = (guest) => guest.evidence === 'verified'
    const witnessed: Preference = (guest) => guest.evidence === 'witness'
    const lead: Preference = (guest) => guest.evidence === 'lead'
    const exposed: Preference = (guest) => guest.risk === 'exposed'
    const friend: Preference = (guest) => guest.close
    const outsideCircle: Preference = (guest) =>
      !guest.close && !guest.verifiedLoyal && !(mood === 'loyal' && guest.backedAlly)
    const useful: Preference = (guest) => Boolean(guest.provedCase)
    const personal: Preference = (guest) => (guest.attackedMe || guest.attackedAlly) && !guest.close
    const pastFriend: Preference = (guest) => guest.bond === 'pact' || guest.bond === 'ally'
    const pivot: Preference = (guest) => !guest.close && !guest.credibleLead && !guest.unreliable
    const self: Preference = (guest) => guest.bond === 'self'
    const overreacts =
      (mood === 'wounded' || mood === 'afraid') &&
      traits.emotionalReactivity >= 0.53 &&
      roll(roleId + ':snap') < 0.48
    const protective = mood === 'loyal' || mood === 'wounded' || traits.warmth > 0.74
    const goals: Record<Goal, readonly Preference[]> = {
      protect: [
        (guest) => guest.risk !== 'protected',
        ...(mood === 'afraid' ? [self] : []),
        protective ? (guest) => guest.close && exposed(guest) : useful,
        exposed,
        pastFriend,
        friend,
        useful,
      ],
      investigate: [verified, witnessed, ...(overreacts ? [personal] : []), lead, outsideCircle],
      return: [
        ...(mood === 'wounded' ? [friend] : []),
        useful,
        pastFriend,
        friend,
        (guest) => !guest.unreliable,
      ],
      vote: [verified, ...(overreacts ? [personal] : []), witnessed, outsideCircle, lead],
      retaliate: [verified, ...(overreacts ? [personal] : []), witnessed, outsideCircle, lead],
      influence: [pivot, (guest) => guest.underScrutiny && !guest.credibleLead, outsideCircle],
      confide: [
        (guest) => !guest.unreliable,
        pastFriend,
        friend,
        (guest) => getCastlePersonality(guest.id).gossipPropensity < 0.4,
      ],
      remove: [
        (guest) => !guest.teammate,
        (guest) => guest.risk !== 'protected',
        ...(overreacts ? [personal] : []),
        (guest) => outsideCircle(guest) && useful(guest),
        (guest) => outsideCircle(guest) && guest.confronted,
        outsideCircle,
        useful,
        exposed,
      ],
    }
    const preferences = goals[goal]
    return candidates.sort((a, b) => {
      for (const prefer of preferences) {
        const difference = Number(prefer(b)) - Number(prefer(a))
        if (difference) return difference
      }
      return roll(roleId + ':' + a.id) - roll(roleId + ':' + b.id) || a.id.localeCompare(b.id)
    })
  }

  function standBy(guestId: string) {
    const guest = read(guestId)
    return guest.close && (!guest.unreliable || (mood === 'loyal' && traits.forgiveness >= 0.7))
  }

  function closeVote(ids: readonly string[]) {
    const [first, ...others] = ids.map(read)
    if (!first || !others.length || first.evidence === 'verified') return
    const witness = others.find(({ evidence }) => evidence === 'verified')
    if (witness) return witness.id
    const alternative = (guest: typeof first) =>
      !guest.teammate && (guest.evidence !== 'thin' || first.evidence === 'thin')
    if (
      first.evidence !== 'witness' &&
      (mood === 'wounded' || mood === 'afraid') &&
      roll('vote:react') < traits.emotionalReactivity * 0.55
    ) {
      const rival = others.find(
        (guest) =>
          alternative(guest) &&
          !guest.close &&
          (guest.attackedMe || (traits.loyalty >= 0.75 && guest.attackedAlly))
      )
      if (rival) return rival.id
    }
    const plan = recent
      .filter(
        (entry) =>
          entry.kind === 'vote-plan' &&
          entry.day === run.day &&
          entry.accepted &&
          entry.suspectId &&
          (entry.actorId === observerId || entry.recipientId === observerId) &&
          standBy(entry.actorId === observerId ? entry.recipientId : entry.actorId)
      )
      .at(-1)
    if (plan && first.evidence !== 'witness') {
      const pledged = others.find(
        (guest) => guest.id === plan.suspectId && !guest.teammate && !standBy(guest.id)
      )
      if (pledged) return pledged.id
    }
    if (
      first.evidence !== 'witness' &&
      (standBy(first.id) || (first.backedAlly && mood === 'loyal'))
    )
      return others.find((guest) => alternative(guest) && !guest.backedAlly && !standBy(guest.id))
        ?.id
  }

  return {
    observerId,
    side: view.role,
    traits,
    entries,
    pressure,
    mood,
    brokenPact,
    roll,
    read,
    rank,
    standBy,
    closeVote,
  }
}

export type CastleJudgment = ReturnType<typeof createCastleJudgment>
