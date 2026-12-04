import { BETRAYALS_SOCIAL_RECHARGE_DAILY_LIMIT } from '../services/ads/adDailyUsage'
import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'

export type EnergyRechargeOffer = {
  watch: () => Promise<boolean>
  pending: boolean
  dailyLimit: boolean
  notice?: string
}

export function BetrayalsEnergyRecharge({
  offer,
  amount,
  showHeading = true,
}: {
  offer: EnergyRechargeOffer
  amount: number
  showHeading?: boolean
}) {
  const { t } = useBetrayalsLanguage()
  return (
    <section className="betrayals-energy-recharge" aria-label={t('Recharge Social Energy')}>
      {(showHeading || offer.dailyLimit || offer.notice) && (
        <div>
          {showHeading && <strong>{t('Out of Energy')}</strong>}
          {offer.dailyLimit && (
            <small>
              {t('You have used all {limit} ad recharges for today.', {
                limit: BETRAYALS_SOCIAL_RECHARGE_DAILY_LIMIT,
              })}
            </small>
          )}
          {offer.notice && <small role="status">{t(offer.notice)}</small>}
        </div>
      )}
      {!offer.dailyLimit && (
        <button
          type="button"
          className="sp2-execute"
          disabled={offer.pending}
          onClick={() => void offer.watch()}
        >
          {offer.pending ? t('Opening ad.') : t('Watch ad for +{amount} Energy', { amount })}
        </button>
      )}
    </section>
  )
}
