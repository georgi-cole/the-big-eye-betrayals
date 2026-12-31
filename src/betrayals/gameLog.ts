import type { Run, SocialEntry } from './run.ts'
import { CASTLE_ROLE_CATALOG, castleRoleFor } from './castleRoles.ts'
import { describeCastleRoleIntel } from './roleAi.ts'

export type GameLogEntry = {
  day: number
  text: string
  kind: 'season' | 'vote' | 'departure' | 'conversation'
}

function guestName(run: Run, id: string) {
  return run.seats.find((seat) => seat.id === id)?.name ?? 'A guest'
}

function departure(seat: Run['seats'][number]): GameLogEntry[] {
  const exit = seat.exit
  if (!exit) return []
  const role = exit.revealedRole === 'betrayer' ? 'Betrayer' : 'Loyal'
  return [
    {
      day: exit.day,
      kind: 'departure',
      text:
        exit.cause === 'banished'
          ? `${seat.name} was banished.${exit.revealedRole ? ` Their role was revealed as ${role}.` : ''}`
          : exit.cause === 'plain-sight'
            ? `${seat.name} was murdered in the Great Hall.`
            : `${seat.name} did not return at dawn.`,
    },
  ]
}

function personalActivity(run: Run, entries: readonly SocialEntry[]): GameLogEntry[] {
  return entries.flatMap(
    ({ day, actorId, recipientId, kind, accepted, alliance, shieldPlan, suspectId, roleIntel }) => {
      if (
        kind === 'table-pressure' ||
        kind === 'secret-meeting' ||
        (actorId !== run.humanId && recipientId !== run.humanId)
      )
        return []
      const guest = guestName(run, actorId === run.humanId ? recipientId : actorId)
      if (kind === 'castle-role-intel' && roleIntel)
        return [
          {
            day,
            kind: 'conversation',
            text: describeCastleRoleIntel(
              roleIntel,
              guest,
              (id) => guestName(run, id),
              (source, params) =>
                source.replace(/\{(\w+)\}/g, (_, key: string) => String(params?.[key] ?? key))
            ),
          },
        ]
      if (kind === 'lay-low') return [{ day, text: 'You laid low.', kind: 'conversation' }]
      if (kind === 'eavesdrop')
        return [{ day, text: 'You listened in on a castle conversation.', kind: 'conversation' }]
      if (kind === 'found-alliance')
        return [
          {
            day,
            text: accepted
              ? `You founded ${alliance?.name}.`
              : 'Your alliance invitation fell through.',
            kind: 'conversation',
          },
        ]
      if (kind === 'alliance-update')
        return [{ day, text: `You followed up on ${alliance?.name}.`, kind: 'conversation' }]
      if (kind === 'explore-castle')
        return [{ day, text: 'You explored the castle and gathered Info.', kind: 'conversation' }]
      if (kind === 'group-chat')
        return [{ day, text: `You caught up with ${guest} in a group chat.`, kind: 'conversation' }]
      if (kind === 'shield-request') {
        return accepted
          ? []
          : [
              {
                day,
                text: `${guest} declined your request for a Night Shield.`,
                kind: 'conversation',
              },
            ]
      }
      if (kind === 'shield-plans') {
        const text =
          shieldPlan === 'keep'
            ? `${guest} said they planned to keep the Night Shield.`
            : shieldPlan === 'open-to-gift'
              ? `${guest} said they might pass on the Night Shield.`
              : `${guest} kept their shield plans private.`
        return [{ day, text, kind: 'conversation' }]
      }
      const text =
        kind === 'alliance' && accepted
          ? `You and ${guest} formed an alliance.`
          : kind === 'vote-plan' && accepted && suspectId
            ? `You and ${guest} promised to vote for ${guestName(run, suspectId)}.`
            : kind === 'shield-gift'
              ? actorId === run.humanId
                ? `You gave ${guest} a Night Shield.`
                : `${guest} gave you a Night Shield.`
              : `You spoke privately with ${guest}.`
      return [{ day, text, kind: 'conversation' }]
    }
  )
}

export function gameLogFor(run: Run): GameLogEntry[] {
  if (run.activity) return run.activity
  const opening: GameLogEntry = {
    day: 1,
    kind: 'season',
    text: `The season began with ${run.seats.length} guests.`,
  }
  return [opening, ...run.seats.flatMap(departure), ...personalActivity(run, run.social)].sort(
    (a, b) => a.day - b.day
  )
}

export function recordGameActivity(previous: Run | null, next: Run): Run {
  if (!previous || previous.id !== next.id) return { ...next, activity: gameLogFor(next) }
  const entries: GameLogEntry[] = []
  const add = (text: string, kind: GameLogEntry['kind'] = 'season') => {
    entries.push({ day: next.day, kind, text })
  }
  if (next.day > previous.day) add('The castle opened for a new day.')
  const ultimatum = next.private.recruitment?.ultimatumAnswer
  if (ultimatum?.accepted && !previous.private.recruitment?.ultimatumAnswer) {
    if (ultimatum.targetId === next.humanId) add('You joined the Betrayers.')
    else if (ultimatum.recruiterId === next.humanId) add('The ultimatum was accepted')
  }
  let kamikazeVictim: string | undefined
  for (const card of next.private.castleRoles ?? []) {
    const used = card.used
    const priorUse = castleRoleFor(previous, card.guestId)?.used
    if (
      !used ||
      used === priorUse ||
      (used.roleId === 'medium' && priorUse?.roleId === 'medium' && used.day === priorUse.day)
    )
      continue
    if (used.roleId === 'last-will') {
      const role = used.revealedRole
        ? ` with the ${CASTLE_ROLE_CATALOG[used.revealedRole].title} role`
        : ''
      add(
        `Last Will revealed ${guestName(next, used.targetId)} as ${used.allegiance === 'betrayer' ? 'a Betrayer' : 'a Loyal'}${role}.`
      )
    }
    if (used.roleId === 'medium') add(`${guestName(next, used.targetId)} returned to the castle.`)
    if (used.roleId === 'bad-witch') add('The Round Table fell asleep. The ballot was cancelled.')
    if (used.roleId === 'kamikaze') {
      const target = guestName(next, used.targetId)
      if (!used.blocked && !used.mark) kamikazeVictim = used.targetId
      add(
        used.mark
          ? target + ' was marked for scrutiny by the Kamikaze.'
          : used.blocked
            ? `${target} was protected from the Kamikaze.`
            : `${target} was taken out by the Kamikaze.`,
        'departure'
      )
    }
  }
  const shieldSave = next.private.lastShieldSave
  if (next.day > previous.day && shieldSave?.day === next.day && shieldSave.id === next.humanId) {
    add('Your Night Shield stopped the Conclave’s attempt.')
  }
  if (next.immunityId && next.immunityId !== previous.immunityId) {
    add(`${guestName(next, next.immunityId)} won immunity.`)
  }
  if (next.pot > previous.pot) {
    add(`${(next.pot - previous.pot).toLocaleString()} was added to the pot.`)
  }
  const lastArgument = next.tableArguments?.at(-1)
  const tableCase =
    next.tableSway !== previous.tableSway
      ? next.tableSway
      : next.tableArguments !== previous.tableArguments && lastArgument?.exchange
        ? lastArgument
        : undefined
  if (tableCase?.investigation) {
    add(
      `You brought an account about ${guestName(next, tableCase.targetId)} to the Round Table.`,
      'conversation'
    )
  }
  if (previous.tableCount && next.runoffIds && next.tableRound !== previous.tableRound) {
    add(`A tie sent ${next.runoffIds.length} guests to a runoff.`, 'vote')
  }
  if (next.lastTable && next.lastTable !== previous.lastTable) {
    const { banishedId, tally, tiedByDraw } = next.lastTable
    const guest = guestName(next, banishedId)
    const votes = tally[banishedId] ?? 0
    add(
      tiedByDraw
        ? `The tied ballot went to a draw. ${guest} was drawn.`
        : `${guest} received ${votes} ${votes === 1 ? 'vote' : 'votes'} at the Round Table.`,
      'vote'
    )
  }
  entries.push(
    ...next.seats.flatMap((seat, index) =>
      seat.exit && seat.id !== kamikazeVictim && !previous.seats[index]?.exit ? departure(seat) : []
    )
  )
  entries.push(...personalActivity(next, next.social.slice(previous.social.length)))
  if (next.result && !previous.result) {
    add(
      next.result.winningRole === 'none'
        ? 'The season ended with the pot unclaimed.'
        : next.result.winningRole === 'loyal'
          ? 'The Loyals won the season.'
          : 'The Betrayers won the season.'
    )
  }
  return entries.length ? { ...next, activity: [...gameLogFor(previous), ...entries] } : next
}
