import type { ChallengePrizeRule } from './challengePrizes'
import type { Run } from './run'
import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'
import './challengePrizeDisplay.css'

export function ChallengePrizeAmount({ rule }: { rule: ChallengePrizeRule }) {
  const { t, language } = useBetrayalsLanguage()
  return rule.cap === null
    ? t('All banked Eyeros go to the pot')
    : t('Up to {amount} Eyeros for the pot', { amount: rule.cap.toLocaleString(language) })
}

export function ChallengePrizeBrief({ rule }: { rule: ChallengePrizeRule }) {
  const { t } = useBetrayalsLanguage()
  return (
    <section className="betrayals-prize-brief" aria-label={t('Challenge prize')}>
      <h3>
        <ChallengePrizeAmount rule={rule} />
      </h3>
      <details>
        <summary aria-label={t('More details about prize conditions')}>{t('More details')}</summary>
        <p>{t(rule.description)}</p>
        <ul>
          {rule.details.map((detail) => (
            <li key={detail}>{t(detail)}</li>
          ))}
        </ul>
      </details>
    </section>
  )
}

export function ChallengePrizeResult({
  receipt,
  banked,
}: {
  receipt: NonNullable<Run['pendingChallengePrize']>
  banked: boolean
}) {
  const { t, language } = useBetrayalsLanguage()
  const amount = receipt.amount.toLocaleString(language)
  return (
    <p className="betrayals-prize-result__total" role="status">
      {banked
        ? t('{amount} Eyeros added to the season pot', { amount })
        : t('{amount} Eyeros earned for the season pot', { amount })}
    </p>
  )
}
