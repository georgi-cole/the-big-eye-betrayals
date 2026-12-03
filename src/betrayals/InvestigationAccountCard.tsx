import type { ReactNode } from 'react'
import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'
import { accountLabel, accountText } from './pulseView'
import type { PlayerAccount } from './pulseView'

export function InvestigationAccountCard({
  account,
  name,
  children,
  inPulse = false,
}: {
  account: PlayerAccount
  name: (id: string) => string
  children?: ReactNode
  inPulse?: boolean
}) {
  const { t } = useBetrayalsLanguage()
  return (
    <article
      className={
        inPulse
          ? 'investigation-account house-pulse__card house-pulse__card--intel'
          : 'investigation-account'
      }
      data-access={account.access}
    >
      <header className={inPulse ? 'house-pulse__card-top' : undefined}>
        <span>{t(accountLabel(account))}</span>
        <span>
          {t('Day')} {account.claim?.day ?? account.day}
          {account.claim?.period === 'afternoon' ? ` · ${t('Afternoon')}` : ''}
        </span>
      </header>
      <p>{accountText(account, name, t)}</p>
      {(account.speakerId || account.nearbyId) && (
        <small>
          {account.speakerId && (
            <span>
              {account.sourceId
                ? t('{speaker}, via {source}', {
                    speaker: name(account.speakerId),
                    source: name(account.sourceId),
                  })
                : name(account.speakerId)}
            </span>
          )}
          {account.nearbyId && (
            <span>
              {name(account.nearbyId)} {t('was nearby.')}
            </span>
          )}
        </small>
      )}
      {children && <div className="investigation-account__actions">{children}</div>}
    </article>
  )
}
