import { REALITY_PRESET_TUNING } from '../modes/realityMode.ts'
import { castleCompatibility, getCastlePersonality } from './characterPersonality.ts'
import { mulberry32, seededPickN } from '../store/rng.ts'
import { openInvestigationDay } from './castleIncidents.ts'
import { advancePreparation, commandToken, eligibleBanishmentTargets } from './run.ts'
import type { Run } from './run.ts'
import { relationship } from './perception.ts'
import { applySocialMove, getSocialView, hasAlliance, hasSocialStrain } from './social.ts'
import type { SocialMove } from './social.ts'
import { chooseTarget, resolutionPerspective } from './strategy.ts'
import { closeCastleMoment } from './castleLife.ts'
import { hasRequiredIncoming, settleOptionalContacts } from './incoming.ts'
import { settleUnansweredVoteOffers } from './votePlans.ts'
import { prepareDayCastleRoles } from './castleRoleEvents.ts'
import { createCastleJudgment } from './castleJudgment.ts'
import { introvertDay } from './castleRoles.ts'
import { backgroundFollowUp } from './backgroundConversation.ts'

export function advanceDayBeat(run: Run): Run {
  if (run.presentation?.length || run.private.departurePower || hasRequiredIncoming(run)) return run
  const prepared = prepareDayCastleRoles(run)
  if (run.phase === 'dawn' && !run.dayFlow?.castleDay)
    return openInvestigationDay(advancePreparation(prepared, commandToken(prepared)))
  if (run.phase !== 'social' && run.phase !== 'dawn') return run
  let active = closeCastleMoment(settleOptionalContacts(prepared))
  const preset = run.options.realityMode
  const afternoon = run.phase === 'social' && run.dayFlow?.castleDay
  const rng = mulberry32(run.publicSeed ^ (run.day * 917) ^ (afternoon ? 40343 : 0))
  const seats = run.seats.filter(({ exit }) => !exit)
  const actors = seats.filter(({ id }) => id !== run.humanId)
  const count =
    preset === 'off' ? 1 : Math.round(3 * REALITY_PRESET_TUNING[preset].arcIntensityMultiplier)
  for (const actor of seededPickN(rng, actors, Math.min(actors.length, count))) {
    const conversations = getSocialView(active, actor.id)
    const personality = getCastlePersonality(actor.id)
    // Actors approach the human through their incoming conversations, where the player can answer.
    const contacts = actors
      .filter(({ id }) => id !== actor.id)
      .map(({ id }) => {
        const { bond, reliability } = relationship(conversations, actor.id, id)
        const recent = conversations.filter(
          ({ actorId, recipientId, day }) =>
            day >= active.day - 1 &&
            ((actorId === actor.id && recipientId === id) ||
              (recipientId === actor.id && actorId === id))
        ).length
        const compatibility = castleCompatibility(actor.id, id)
        const peer = getCastlePersonality(id)
        const complementary = peer.assertiveness * (1 - personality.assertiveness)
        const score =
          bond * (0.59 + personality.loyalty * 0.25) +
          reliability * 0.4 +
          compatibility * 0.23 +
          complementary * 0.12 +
          rng() * 0.35 -
          Math.min(0.25, recent * 0.055)
        return { id, bond, reliability, compatibility, score }
      })
    contacts.sort((a, b) => b.score - a.score)
    const quietTomorrow = introvertDay({ ...active, day: active.day + 1 }, actor.id)
    const confidant =
      quietTomorrow &&
      createCastleJudgment(active, actor.id)
        .rank(
          'introvert',
          contacts.map(({ id }) => id)
        )
        .find(({ close, unreliable }) => close && !unreliable)
    const contact =
      (confidant ? contacts.find(({ id }) => id === confidant.id) : undefined) ?? contacts[0]
    if (!contact) continue
    const recipientId = contact.id
    const targets = eligibleBanishmentTargets(active, actor.id).filter((id) => id !== recipientId)
    const perspective = resolutionPerspective(active, actor.id, targets)
    const suspectId = chooseTarget(perspective, 'case')
    const proposed = conversations
      .filter(
        (entry) =>
          entry.actorId === recipientId &&
          entry.recipientId === actor.id &&
          entry.suspectId &&
          targets.includes(entry.suspectId) &&
          entry.day >= active.day - 1 &&
          (entry.kind === 'share-suspicion' || entry.kind === 'question')
      )
      .at(-1)?.suspectId
    const defends = proposed && relationship(conversations, actor.id, proposed).bond > 0.24
    const roll = rng()
    const options: { move: SocialMove; preference: number }[] = []
    const offer = (kind: SocialMove['kind'], preference: number, subject?: string) =>
      options.push({
        move: { actorId: actor.id, recipientId, kind, suspectId: subject },
        preference: preference + rng() * 0.26,
      })

    if (hasSocialStrain(conversations, actor.id, recipientId) && roll < personality.forgiveness) {
      offer('mend-fences', 0.42 + personality.forgiveness * 0.45)
    }
    if (confidant && suspectId) offer('vote-plan', 0.88, suspectId)
    if (defends && roll < personality.loyalty)
      offer('defend-guest', 0.35 + personality.loyalty * 0.4, proposed)
    if (contact.bond > 0.15 && roll < 0.2 + personality.strategicCalculation * 0.35) {
      const targetId = chooseTarget(perspective, 'table')
      if (targetId) offer('vote-plan', 0.28 + personality.strategicCalculation * 0.49, targetId)
    }
    if (contact.bond >= 0.12 && !hasAlliance(conversations, actor.id, recipientId) && roll < 0.48) {
      offer('alliance', 0.33 + contact.compatibility * 0.48)
    }
    if (suspectId && contact.bond >= 0 && roll < 0.22 + personality.gossipPropensity * 0.42) {
      offer('share-suspicion', 0.18 + personality.gossipPropensity * 0.54, suspectId)
    }
    if (contact.bond < 0.38 && roll < 0.32 + personality.warmth * 0.46)
      offer('rapport', 0.17 + personality.warmth * 0.48 + contact.compatibility * 0.13)
    if (suspectId) offer('question', 0.17 + personality.strategicCalculation * 0.23, suspectId)
    const followUp = backgroundFollowUp(active, actor.id, contacts)
    if (followUp) options.push({ move: followUp, preference: 2 })
    options.sort((a, b) => b.preference - a.preference)
    for (const { move } of options) {
      const next = applySocialMove(active, commandToken(active), move)
      if (next === active) continue
      active = next
      break
    }
  }
  if (afternoon) active = settleUnansweredVoteOffers(active)
  if (active.dayFlow && !afternoon) {
    const provisional = Object.fromEntries(
      actors.flatMap(({ id }) => {
        const target = chooseTarget(
          resolutionPerspective(active, id, eligibleBanishmentTargets(active, id)),
          'table'
        )
        return target ? [[id, target]] : []
      })
    )
    active = { ...active, dayFlow: { ...active.dayFlow, provisional } }
  }
  return advancePreparation(active, commandToken(active))
}
