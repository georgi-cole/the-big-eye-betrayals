import { useState } from 'react'
import { cinematicLookId } from './cinematicCast'
import type { CinematicCastMember } from './CinematicScene'
import type { RecruitmentKind } from './recruitment'
import './RecruitmentCinematic.css'

const art = import.meta.env.BASE_URL + 'assets/betrayals/'

export function RecruitmentVisitor({
  recruiter,
  revealed,
  answering,
}: {
  recruiter?: CinematicCastMember
  revealed: boolean
  answering?: boolean
}) {
  const [cutoutFailed, setCutoutFailed] = useState(false)
  const look = revealed && recruiter ? cinematicLookId(recruiter) : undefined
  const portrait = revealed && (!look || cutoutFailed) ? recruiter?.portrait : undefined
  const picture = revealed
    ? look && !cutoutFailed
      ? art + 'conclave/' + look + '-speaking.webp'
      : portrait
    : art + 'conclave/hood-lift.webp'

  return (
    <div
      className="betrayals-hotel__camera recruitment-visitor"
      data-revealed={revealed}
      data-answering={answering || undefined}
      aria-hidden="true"
    >
      <img
        className="betrayals-cine__backdrop"
        src={art + (answering ? 'hotel-chair.webp' : 'hotel-door.webp')}
        alt=""
      />
      {picture && (
        <img
          className="recruitment-visitor__figure"
          data-portrait={Boolean(portrait) || undefined}
          src={picture}
          alt=""
          draggable={false}
          onError={look && !cutoutFailed ? () => setCutoutFailed(true) : undefined}
        />
      )}
    </div>
  )
}

export function RecruitmentReplyShot({
  kind,
  accepted,
}: {
  kind: RecruitmentKind
  accepted: boolean
}) {
  const reply = accepted ? 'joined' : kind === 'ultimatum' ? 'left' : 'loyal'
  const shot =
    reply === 'joined'
      ? 'conclave/threshold.webp'
      : reply === 'left'
        ? 'hotel-night/arrival.webp'
        : 'hotel-chair.webp'
  return (
    <div
      className="betrayals-hotel__camera recruitment-reply"
      data-reply={reply}
      aria-hidden="true"
    >
      <img className="betrayals-cine__backdrop" src={art + shot} alt="" draggable={false} />
    </div>
  )
}
