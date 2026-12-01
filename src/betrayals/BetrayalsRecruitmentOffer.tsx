import type { RecruitmentKind } from './recruitment'
import './BetrayalsRecruitmentOffer.css'

type OfferKind = RecruitmentKind | 'legacy'

export function BetrayalsRecruitmentOffer({
  kind,
  shielded,
  recruiter,
}: {
  kind: OfferKind
  shielded: boolean
  recruiter?: { name: string; portrait?: string }
}) {
  if (kind === 'ultimatum') {
    return (
      <div className="betrayals-recruitment-offer">
        {recruiter?.portrait && <img src={recruiter.portrait} alt="" />}
        <p>
          <strong>{recruiter?.name ?? 'Your visitor'}</strong> is the last Betrayer.
        </p>
        <p>Join them or leave the castle at dawn.</p>
      </div>
    )
  }
  return (
    <p>
      {kind === 'invitation'
        ? 'The Conclave invites you to join. You can decline and stay Loyal.'
        : shielded
          ? 'The Conclave asks you to join. Your Night Shield lets you decline and stay Loyal.'
          : 'The Conclave asks you to join. If you decline, you leave the castle.'}
    </p>
  )
}
