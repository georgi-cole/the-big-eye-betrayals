import type { ChallengePrizeRule } from './challengePrizes'
import type { Run } from './run'
import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'
import './challengePrizeDisplay.css'

export function ChallengePrizeBrief({ rule }: { rule: ChallengePrizeRule }) {
  const { t, language } = useBetrayalsLanguage()
  return (
    <section className="betrayals-prize-brief" aria-label={t('Challenge prize')}>
      <h3>
        {rule.cap === null
          ? t('All banked Eyeros go to the pot')
          : t('Up to {amount} Eyeros for the pot', { amount: rule.cap.toLocaleString(language) })}
      </h3>
      <p>{t(rule.description)}</p>
      <details>
        <summary aria-label={t('More details about prize conditions')}>{t('More details')}</summary>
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
    <div className="betrayals-prize-result">
      <p className="betrayals-prize-result__total" role="status">
        {banked
          ? t('{amount} Eyeros added to the season pot', { amount })
          : t('{amount} Eyeros earned for the season pot', { amount })}
      </p>
      <details>
        <summary aria-label={t('More details about this prize')}>{t('More details')}</summary>
        <dl>
          {receipt.lines.map(({ label, detail, amount: value }, index) => (
            <div key={index}>
              <dt>
                {t(label)}
                {detail && <small>{t(detail)}</small>}
              </dt>
              <dd>{value.toLocaleString(language, { signDisplay: 'exceptZero' })}</dd>
            </div>
          ))}
        </dl>
      </details>
    </div>
  )
}
