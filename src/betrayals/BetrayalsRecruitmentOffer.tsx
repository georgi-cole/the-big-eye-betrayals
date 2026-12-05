import { ULTIMATUM_MIN_CAST, type RecruitmentKind } from './recruitment'
import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'
import './BetrayalsRecruitmentOffer.css'

type OfferKind = RecruitmentKind | 'legacy'

export function BetrayalsRecruitmentOffer({
  kind,
  shielded,
  recruiter,
  livingCount,
}: {
  kind: OfferKind
  shielded: boolean
  recruiter?: { name: string; portrait?: string }
  livingCount?: number
}) {
  const { t } = useBetrayalsLanguage()
  if (kind === 'ultimatum') {
    return (
      <div className="betrayals-recruitment-offer">
        {recruiter?.portrait && <img src={recruiter.portrait} alt="" />}
        <p>{t('{name} is the last Betrayer.', { name: recruiter?.name ?? t('Your visitor') })}</p>
        <p>
          {t(
            (livingCount ?? 0) >= ULTIMATUM_MIN_CAST
              ? 'Accept to vote with them tonight, or leave the castle at dawn.'
              : 'Join them or leave the castle at dawn.'
          )}
        </p>
      </div>
    )
  }
  return (
    <p>
      {t(
        kind === 'invitation'
          ? 'The Conclave invites you to join. You can decline and stay Loyal.'
          : shielded
            ? 'The Conclave asks you to join. Your Night Shield lets you decline and stay Loyal.'
            : 'The Conclave asks you to join. If you decline, you leave the castle.'
      )}
    </p>
  )
}
