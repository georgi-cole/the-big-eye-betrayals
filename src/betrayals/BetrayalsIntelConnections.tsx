import { InvestigationButton } from './BetrayalsInvestigationOptions'
import { InvestigationAccountCard } from './InvestigationAccountCard'
import type { IntelConnection } from './intelConnections'
import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'
import type { PlayerAccount } from './pulseView'
import type { InvestigationControls } from './socialInvestigation'

const labels = {
  conflict: 'Conflicting accounts',
  'shared-source': 'One source, two accounts',
  'unconfirmed-source': 'Check where it came from',
  'changed-position': 'A position changed',
  'changed-agreement': 'A vote agreement changed',
  'public-pressure': 'Your name at the Round Table',
} satisfies Record<IntelConnection['kind'], string>

type Translate = ReturnType<typeof useBetrayalsLanguage>['t']

function connectionText(
  connection: IntelConnection,
  coverFocus: boolean,
  name: (id: string) => string,
  t: Translate
) {
  switch (connection.kind) {
    case 'conflict':
      return t('Two accounts about {guest} disagree. Check what each person actually saw.', {
        guest: name(connection.guestId),
      })
    case 'shared-source':
      return t(
        'Both accounts about {guest} trace back to one person. Look for an independent account.',
        {
          guest: name(connection.guestId),
        }
      )
    case 'unconfirmed-source':
      return t(
        'The accounts about {guest} sound alike. Ask where the secondhand account came from.',
        {
          guest: name(connection.guestId),
        }
      )
    case 'changed-position':
      return t(
        connection.publicDefense
          ? '{guest} defended {target} at the Round Table, then voted for them. Ask what changed.'
          : '{guest} was described as defending {target}, then voted for them. Ask what changed.',
        { guest: name(connection.guestId), target: name(connection.expectedId) }
      )
    case 'changed-agreement':
      return t(
        '{guest} agreed to vote for {target}. The archived ballot shows a different vote. Ask what changed before making another deal.',
        { guest: name(connection.guestId), target: name(connection.expectedId) }
      )
    case 'public-pressure':
      return t(
        coverFocus
          ? '{count} guests voted for you. Review what you said in public before deciding how to address it.'
          : '{count} guests voted for you. Ask a voter what made them put your name down.',
        { count: connection.ballots?.length ?? 0 }
      )
  }
}

export function BetrayalsIntelConnections({
  connections,
  coverFocus,
  accounts,
  name,
  investigation,
}: {
  connections: readonly IntelConnection[]
  coverFocus: boolean
  accounts: readonly PlayerAccount[]
  name: (id: string) => string
  investigation?: Pick<InvestigationControls, 'open' | 'reason' | 'act'>
}) {
  const { t } = useBetrayalsLanguage()
  if (!connections.length) return null
  return (
    <section className="pulse-connections" aria-label={t('Worth a closer look')}>
      <h3>{t('Worth a closer look')}</h3>
      {connections.map((connection) => {
        const { id, day, kind, reportIds, ballots, followUp } = connection
        return (
          <article className="pulse-connection pulse-ballots" key={id}>
            <header>
              <h4>
                {t(
                  kind === 'public-pressure' && coverFocus
                    ? 'Public attention on you'
                    : labels[kind]
                )}
              </h4>
              <small>{t('Day {day}', { day })}</small>
            </header>
            <p>{connectionText(connection, coverFocus, name, t)}</p>
            <details>
              <summary>{t('Review sources')}</summary>
              <div className="pulse-connection__sources">
                {reportIds?.map((reportId) => {
                  const account = accounts.find((item) => item.id === reportId)
                  return account ? (
                    <InvestigationAccountCard
                      key={reportId}
                      account={account}
                      name={name}
                      inPulse
                    />
                  ) : null
                })}
                {ballots && (
                  <section aria-label={t('Round Table ballots')}>
                    <strong>{t('Round Table ballots')}</strong>
                    <ul>
                      {ballots.map(({ voterId, targetId }) => (
                        <li key={voterId}>
                          {name(voterId)} {t('voted for')} {name(targetId)}.
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                {followUp && investigation?.open && (
                  <div className="investigation-account__actions">
                    <InvestigationButton investigation={investigation} action={followUp}>
                      {t(followUp.kind === 'source' ? 'Trace the source' : 'Hear their side')}
                    </InvestigationButton>
                  </div>
                )}
              </div>
            </details>
          </article>
        )
      })}
    </section>
  )
}
