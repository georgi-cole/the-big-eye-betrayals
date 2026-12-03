import { castleAlliances, defaultAllianceFounder } from './allianceRecords.ts'
import { guestImpressions } from './guestImpressions.ts'
import {
  describeClaim,
  formatInvestigationMessage,
  guestName,
  investigationFor,
} from './investigationRecords.ts'
import type { IntelReport } from './investigationRecords.ts'
import { getSocialView, hasPersonalAlliance } from './perception.ts'
import type { Run } from './run.ts'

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
  const guests = run.seats.filter(({ id }) => id !== run.humanId)
  const activePacts = guests.filter(
    ({ id, exit }) => !exit && hasPersonalAlliance(social, run.humanId, id)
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
  return {
    guests,
    activePacts,
    alliances,
    commitments,
    accounts: knownAccounts(run),
    saved: state.saved,
    watches: state.watches.slice().reverse(),
    witnesses: state.witnesses.slice().reverse(),
    notes: state.notes,
    votes: state.votes.slice().reverse(),
  }
}
