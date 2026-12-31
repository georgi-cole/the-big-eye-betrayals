import { getCastlePersonality } from './characterPersonality.ts'
import { between, getSocialView } from './perception.ts'
import { eligibleBanishmentTargets } from './run.ts'
import type { Run } from './run.ts'
import { latestPact, socialMoveKinds } from './social.ts'
import type { SocialMove } from './social.ts'
import { chooseTarget, resolutionPerspective } from './strategy.ts'

type Contact = { id: string; bond: number; reliability: number }

/** A follow-up occupies an existing NPC action slot and uses only the actor's own
 * exchanges and public eligibility. All offers still go through applySocialMove.
 */
export function backgroundFollowUp(
  run: Run,
  actorId: string,
  rankedContacts: readonly Contact[]
): SocialMove | undefined {
  const active = new Set(run.seats.filter(({ exit }) => !exit).map(({ id }) => id))
  if (run.presentation?.length || actorId === run.humanId || !active.has(actorId)) return
  const contacts = rankedContacts.filter(
    ({ id }) => id !== actorId && id !== run.humanId && active.has(id)
  )
  const notes = getSocialView(run, actorId)
  const personality = getCastlePersonality(actorId)
  const kinds = socialMoveKinds(run)
  const targets = eligibleBanishmentTargets(run, actorId)
  const eligibleTogether = (peer: string, subject: string) =>
    targets.includes(subject) && eligibleBanishmentTargets(run, peer).includes(subject)
  const move = (kind: SocialMove['kind'], recipientId: string, suspectId: string): SocialMove => ({
    actorId,
    recipientId,
    kind,
    suspectId,
  })

  if (kinds.includes('vote-plan')) {
    // An announced Immunity invalidates the target, not the relationship.
    // Reopen the pact once, with the same partner and a mutually eligible alternative.
    if (run.immunityId) {
      for (const contact of contacts) {
        const pact = latestPact(notes, actorId, contact.id, run.day)
        if (!pact || pact.suspectId !== run.immunityId || pact.pledgeResult) continue
        if (
          notes
            .slice(notes.indexOf(pact) + 1)
            .some(
              (entry) =>
                entry.day === run.day &&
                entry.kind === 'vote-plan' &&
                between(entry, actorId, contact.id)
            )
        )
          continue
        const alternatives = targets.filter((id) => eligibleTogether(contact.id, id))
        const replacement = chooseTarget(resolutionPerspective(run, actorId, alternatives), 'table')
        if (replacement) return move('vote-plan', contact.id, replacement)
      }
    }

    // One attempted reroute for a declined pitch. Do not retry the same person,
    // start a new chain of refusals, or replace a commitment already accepted.
    const rejected = notes.find(
      (entry) =>
        entry.day === run.day &&
        entry.actorId === actorId &&
        entry.kind === 'vote-plan' &&
        entry.accepted === false &&
        entry.recipientId !== run.humanId &&
        !!entry.suspectId &&
        targets.includes(entry.suspectId)
    )
    if (rejected?.suspectId) {
      const subject = rejected.suspectId
      const alreadyPitched = notes.some(
        (entry) =>
          entry !== rejected &&
          entry.day === run.day &&
          entry.kind === 'vote-plan' &&
          entry.suspectId === subject &&
          (entry.actorId === actorId || (entry.accepted && entry.recipientId === actorId))
      )
      if (!alreadyPitched) {
        const partner = contacts.find(
          ({ id, bond, reliability }) =>
            id !== rejected.recipientId &&
            bond >= 0.12 &&
            reliability >= -0.1 &&
            eligibleTogether(id, subject) &&
            !latestPact(notes, actorId, id, run.day)
        )
        if (partner) return move('vote-plan', partner.id, subject)
      }
    }
  }

  // A landed private warning is a reason to compare accounts, not proof.
  // Cautious guests seek an independent opinion; more gossipy guests can pass the
  // suspicion to another trusted guest. Never attribute private reports to a stranger.
  for (let index = notes.length - 1; index >= 0; index--) {
    const warning = notes[index]
    const subject = warning.suspectId
    if (
      warning.kind !== 'share-suspicion' ||
      warning.reaction !== 'landed' ||
      warning.recipientId !== actorId ||
      warning.day < run.day - 1 ||
      !subject ||
      !targets.includes(subject)
    )
      continue
    const source = contacts.find(({ id }) => id === warning.actorId)
    if (!source || source.bond < 0.12 || source.reliability < -0.1) continue
    const followUps = notes
      .slice(index + 1)
      .filter(
        (entry) =>
          entry.actorId === actorId &&
          entry.suspectId === subject &&
          (entry.kind === 'ask-about' || entry.kind === 'share-suspicion')
      )
    if (followUps.some(({ kind }) => kind === 'share-suspicion')) continue
    const corroborator = followUps.find(({ kind }) => kind === 'ask-about')
    const trustedPeer = contacts.find(
      ({ id, bond, reliability }) =>
        id !== source.id &&
        id !== subject &&
        id !== corroborator?.recipientId &&
        bond >= 0.12 &&
        reliability >= -0.1
    )
    if (!trustedPeer) continue
    if (kinds.includes('ask-about') && personality.strategicCalculation >= 0.6 && !corroborator) {
      return move('ask-about', trustedPeer.id, subject)
    }
    if (
      kinds.includes('share-suspicion') &&
      personality.gossipPropensity >= 0.6 &&
      (corroborator?.reaction === 'wary' ||
        (!corroborator && personality.strategicCalculation < 0.6))
    ) {
      return move('share-suspicion', trustedPeer.id, subject)
    }
  }
}
