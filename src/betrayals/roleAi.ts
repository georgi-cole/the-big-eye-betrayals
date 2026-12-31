import { CASTLE_ROLE_CATALOG, castleRoleFor, eligibleCastleRole } from './castleRoles.ts'
import { createCastleJudgment } from './castleJudgment.ts'
import { getSocialView, relationship } from './perception.ts'
import { getCastlePersonality } from './characterPersonality.ts'
import { mulberry32 } from '../store/rng.ts'
import { hashId } from './run.ts'
import type { Run, SocialEntry } from './run.ts'

/** What one guest chose to tell another. The owner and recipients are the only observers. */
export type CastleRoleIntel =
  | {
      kind: 'ward-plan' | 'ward-saved'
      role: 'doctor' | 'dark-angel'
      targetId: string
      night: number
    }
  | {
      kind: 'reading'
      role: 'extrasense'
      targetId: string
      night: number
      hasRole: boolean
      recentActivity?: boolean
    }
  | {
      kind: 'survey'
      role: 'columbus'
      guestIds: readonly string[]
      night: number
      hasBetrayer: boolean
    }
  | {
      kind: 'diva'
      role: 'diva'
      targetId: string
      night: number
      shield: boolean
      voteId?: string
    }

export function describeCastleRoleIntel(
  note: CastleRoleIntel,
  guest: string,
  label: (id: string) => string,
  t: (source: string, params?: Record<string, string | number>) => string
): string {
  switch (note.kind) {
    case 'ward-plan':
      return t('{guest} privately discussed protecting {target} tonight.', {
        guest,
        target: label(note.targetId),
      })
    case 'ward-saved':
      return t('{guest} privately claimed their ward saved {target} last night.', {
        guest,
        target: label(note.targetId),
      })
    case 'reading':
      return (
        t(
          note.hasRole
            ? '{guest} shared a reading: {target} held a Castle Role on Night {night}.'
            : '{guest} shared a reading: {target} held no Castle Role on Night {night}.',
          { guest, target: label(note.targetId), night: note.night }
        ) +
        (note.recentActivity === undefined
          ? ''
          : ' ' +
            t(
              note.recentActivity
                ? 'Recent magical activity detected.'
                : 'No recent magical activity detected.'
            ))
      )
    case 'survey':
      return t(
        note.hasBetrayer
          ? '{guest} reported at least one Betrayer among {guests} on Night {night}.'
          : '{guest} found no Betrayers among {guests} on Night {night}.',
        { guest, guests: note.guestIds.map(label).join(', '), night: note.night }
      )
    case 'diva':
      return (
        t(
          note.shield
            ? '{guest} confided that {target} had a Night Shield.'
            : '{guest} confided that {target} had no Night Shield.',
          { guest, target: label(note.targetId) }
        ) +
        (note.voteId
          ? ' ' +
            t('{target}: "I last voted for {subject}."', {
              target: label(note.targetId),
              subject: label(note.voteId),
            })
          : '')
      )
  }
}

/** Role holders share strong information with an ally, or keep it private according to personality. */
export function prepareAiRoleConversations(run: Run): Run {
  if (
    run.ruleset !== 'balanced-v2' ||
    !run.options.castleRoles ||
    !['dawn', 'social', 'shield-deals'].includes(run.phase)
  )
    return run
  let next = run
  for (const card of run.private.castleRoles ?? []) {
    const actorId = card.guestId
    if (
      actorId === run.humanId ||
      card.status === 'retired' ||
      CASTLE_ROLE_CATALOG[card.roleId].faction !== 'loyal' ||
      !run.seats.some(({ id, exit }) => id === actorId && !exit)
    )
      continue
    const entries = getSocialView(next, actorId)
    const traits = getCastlePersonality(actorId)
    const used = castleRoleFor(next, actorId)?.used
    const roll = mulberry32(
      run.publicSeed ^ hashId(actorId + ':role-confide') ^ Math.imul(run.day, 1079)
    )
    const allies = run.seats
      .filter(({ id, exit }) => !exit && id !== actorId)
      .map(({ id }) => ({ id, ...relationship(entries, actorId, id), preference: roll() * 0.13 }))
      .sort(
        (a, b) => b.bond + b.reliability + b.preference - (a.bond + a.reliability + a.preference)
      )
    const contact = allies[0]
    if (!contact) continue
    const trust = contact.bond + contact.reliability
    if (trust < 0.1 && roll() > traits.gossipPropensity * 0.35 + traits.warmth * 0.2) continue
    if (
      trust >= 0.1 &&
      roll() >
        0.35 + Math.max(0, trust) * 0.4 + traits.loyalty * 0.25 + traits.gossipPropensity * 0.15
    )
      continue

    let note: CastleRoleIntel | undefined
    if (used && used.day >= run.day - 1) {
      if ((used.roleId === 'doctor' || (used.roleId === 'dark-angel' && used.ward)) && used.saved)
        note = { kind: 'ward-saved', role: used.roleId, targetId: used.targetId, night: used.day }
      else if (used.roleId === 'extrasense')
        note = {
          kind: 'reading',
          role: 'extrasense',
          targetId: used.targetId,
          night: used.day,
          hasRole: used.hasRole,
          recentActivity: used.recentActivity,
        }
      else if (used.roleId === 'columbus')
        note = {
          kind: 'survey',
          role: 'columbus',
          guestIds: used.guestIds,
          night: used.day,
          hasBetrayer: used.hasBetrayer,
        }
      else if (
        used.roleId === 'diva' &&
        used.day === run.day &&
        (used.fact === 'shield' || used.fact === 'no-shield')
      )
        note = {
          kind: 'diva',
          role: 'diva',
          targetId: used.targetId,
          night: used.day,
          shield: used.fact === 'shield',
          voteId: used.subjectId,
        }
    }
    if (
      !note &&
      (card.roleId === 'doctor' || card.roleId === 'dark-angel') &&
      run.phase === 'social' &&
      eligibleCastleRole(next, actorId, card.roleId) &&
      trust >= 0.18
    ) {
      const proposed = createCastleJudgment(next, actorId)
        .rank(
          'doctor',
          allies.map(({ id }) => id)
        )
        .find(({ risk }) => risk === 'exposed')
      if (proposed)
        note = { kind: 'ward-plan', role: card.roleId, targetId: proposed.id, night: run.day }
    }
    if (!note) continue
    const { kind: noteKind, night: noteNight } = note
    if (
      entries.some(
        ({ kind, actorId: speaker, roleIntel }) =>
          kind === 'castle-role-intel' &&
          speaker === actorId &&
          roleIntel?.kind === noteKind &&
          roleIntel.night === noteNight
      )
    )
      continue
    const marked = note.kind === 'ward-saved' ? note.targetId : undefined
    // A successful intervention can be shared with the beneficiary if the holder trusts them.
    const grateful = marked
      ? allies.find(({ id, bond }) => id === marked && bond >= 0.1)
      : undefined
    const entry: SocialEntry = {
      day: run.day,
      actorId,
      recipientId: grateful?.id ?? contact.id,
      kind: 'castle-role-intel',
      roleIntel: note,
    }
    next = { ...next, social: [...next.social, entry] }
  }
  return next
}
