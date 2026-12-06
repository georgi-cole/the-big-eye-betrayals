import { castleAlliances, defaultAllianceFounder } from './allianceRecords.ts'
import { isConcealedSecretBetrayer } from './castleRoles.ts'
import { guestImpressions } from './guestImpressions.ts'
import { buildIntelConnections } from './intelConnections.ts'
import {
  describeClaim,
  formatInvestigationMessage,
  guestName,
  investigationFor,
} from './investigationRecords.ts'
import type { IntelReport } from './investigationRecords.ts'
import { getSocialView, hasPersonalAlliance } from './perception.ts'
import type { Contestant, Run } from './run.ts'

export type PlayerAccount = Omit<IntelReport, 'incidentId'>

function knownAccounts(run: Run): PlayerAccount[] {
  return investigationFor(run)
    .reports.map(({ incidentId: _internal, ...account }) => account)
    .reverse()
}

export function accountLabel(account: PlayerAccount) {
  switch (account.access) {
    case 'observed':
      return account.method === 'eavesdrop' ? 'You overheard' : 'You observed'
    case 'firsthand':
      return 'Firsthand account'
    case 'hearsay':
      return 'Secondhand account'
    case 'statement':
      return 'Their own account'
    case 'impression':
      return 'Personal impression'
    case 'withheld':
      return 'Held back'
    case 'unavailable':
      return 'Could not say'
  }
}

export function accountText(
  account: PlayerAccount,
  name: (id: string) => string,
  t = formatInvestigationMessage
) {
  const speaker = account.speakerId ? name(account.speakerId) : t('You')
  const guest = name(account.guestId)
  if (account.claim) return describeClaim(account.claim, guest, name, t)
  if (account.impression)
    return t(`{speaker}'s impression of {guest}: "{impression}".`, {
      speaker,
      guest,
      impression: t(account.impression),
    })
  if (account.access === 'withheld')
    return t(
      account.method === 'source'
        ? '{speaker} kept their source to themselves.'
        : '{speaker} chose to keep the conversation private.',
      { speaker }
    )
  if (account.method === 'watch')
    return t('{speaker} did not get a clear look at {guest}.', { speaker, guest })
  return account.speakerId
    ? t('{speaker} had nothing specific to share about {guest}.', { speaker, guest })
    : t('The moment passed before you could see what happened.')
}

export function profileForGuest(run: Run, guestId: string) {
  const state = investigationFor(run)
  const accounts = knownAccounts(run).filter((report) => report.guestId === guestId)
  return {
    guestId,
    name: guestName(run.seats, guestId),
    metrics: guestImpressions(run, guestId),
    accounts,
    saved: state.saved,
    watches: state.watches.filter(({ guestId: id }) => id === guestId),
    witnessRequests: state.witnesses.filter(({ day }) => day === run.day),
    shares: state.shares.filter(({ reportId }) => accounts.some(({ id }) => reportId === id)),
  }
}

export type GuestProfile = ReturnType<typeof profileForGuest>

export function pulseView(run: Run) {
  const state = investigationFor(run)
  const social = getSocialView(run, run.humanId)
  const guests: Contestant[] = run.seats.flatMap(({ id, name, portrait }) =>
    id !== run.humanId ? [{ id, name, portrait }] : []
  )
  const activePacts = guests.filter(
    ({ id }) =>
      run.seats.some((seat) => seat.id === id && !seat.exit) &&
      hasPersonalAlliance(social, run.humanId, id)
  )
  const alliances = castleAlliances(social)
    .filter(({ memberIds }) => memberIds.includes(run.humanId))
    .map((group) => ({ ...group, defaultFounder: defaultAllianceFounder(group, social) }))
  const commitments = social
    .filter(
      (entry) =>
        entry.kind === 'vote-plan' &&
        entry.accepted &&
        (entry.actorId === run.humanId || entry.recipientId === run.humanId)
    )
    .reverse()
  const accounts = knownAccounts(run)
  const votes = state.votes.slice().reverse()
  const table = run.lastTable?.blind === false ? run.lastTable : undefined
  const tableDay = run.seats.find(({ id }) => id === table?.banishedId)?.exit?.day
  const connections = buildIntelConnections({
    day: run.day,
    humanId: run.humanId,
    accounts,
    votes: votes.map(({ day, ballots }) => ({
      day,
      ballots: ballots.map(({ voterId, targetId }) => ({ voterId, targetId })),
    })),
    publicDefenses:
      table && tableDay
        ? (table.defenses ?? []).map(({ speakerId, targetId }) => ({
            day: tableDay,
            speakerId,
            targetId,
          }))
        : [],
    agreements: commitments.flatMap(({ day, actorId, recipientId, suspectId, pledgeResult }) => {
      if (!suspectId) return []
      const initiated = actorId === run.humanId
      return [
        {
          day,
          guestId: initiated ? recipientId : actorId,
          targetId: suspectId,
          changed: Boolean(
            pledgeResult &&
            pledgeResult !== 'void' &&
            !pledgeResult[initiated ? 'recipient' : 'actor']
          ),
        },
      ]
    }),
  })
  const coverFocus =
    run.phase !== 'role-reveal' &&
    run.seats.some(({ id, exit }) => id === run.humanId && !exit) &&
    run.private.betrayers.includes(run.humanId) &&
    !isConcealedSecretBetrayer(run, run.humanId)
  return {
    guests,
    activePacts,
    alliances,
    commitments,
    accounts,
    connections,
    coverFocus,
    saved: state.saved,
    watches: state.watches.slice().reverse(),
    witnesses: state.witnesses.slice().reverse(),
    notes: state.notes,
    votes,
  }
}
