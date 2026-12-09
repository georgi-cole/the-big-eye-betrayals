import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef } from 'react'
import { usePresentationReducedMotion } from '../services/presentation/usePresentationReducedMotion'
import { CASTLE_ROLE_CATALOG, type CastleRoleId } from './castleRoles'
import BetrayalsCinematicSkipButton from './BetrayalsCinematicSkipButton'
import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'
import './RoleCinematicFilm.css'

type Props = {
  roleId: CastleRoleId
  media: Readonly<Record<string, string>>
  reducedMotion?: boolean
  embedded?: boolean
  onContinue: () => void
}

type DetailProps = Pick<Props, 'roleId' | 'media'>

function SleepingConclave({ media }: Pick<Props, 'media'>) {
  return (
    <div className="role-film__conclave">
      <div className="role-film__seat">
        <img src={media.front} className="role-film__hood" alt="" draggable={false} />
      </div>
      <img
        className="role-film__plate role-film__table"
        src={media.detail}
        alt=""
        draggable={false}
      />
      <div className="role-film__spell">
        <i />
        <i />
        <i />
      </div>
    </div>
  )
}

function Ballots() {
  return (
    <div className="role-film__ballots">
      <i />
      <i />
    </div>
  )
}

function Detail({ roleId, media }: DetailProps) {
  switch (roleId) {
    case 'good-witch':
      return <SleepingConclave media={media} />
    case 'secret-betrayer':
    case 'illusionist':
      return <img className="role-film__letter" src={media.letter} alt="" draggable={false} />
    case 'mayor':
    case 'alpha-betrayer':
    case 'politician':
      return <Ballots />
    case 'last-will':
      return <div className="role-film__ink" />
    case 'kamikaze':
      return (
        <div className="role-film__shadows">
          <i />
          <i />
        </div>
      )
    case 'columbus':
      return (
        <div className="role-film__stars">
          {[0, 1, 2, 3, 4].map((point) => (
            <i key={point} />
          ))}
        </div>
      )
    case 'fatigued':
      return (
        <div className="role-film__trials">
          <img src={media.crown} alt="" draggable={false} />
          <img src={media.shield} alt="" draggable={false} />
        </div>
      )
    case 'dark-angel':
      return <img className="role-film__wings" src={media.detail} alt="" draggable={false} />
    default:
      return null
  }
}

export function RoleCinematicFilm({ roleId, media, reducedMotion, embedded, onContinue }: Props) {
  const { t } = useBetrayalsLanguage()
  const systemReduced = usePresentationReducedMotion()
  const still = reducedMotion || systemReduced
  const elapsed = roleId === 'good-witch' ? 6350 : 4900
  const dialog = useRef<HTMLDialogElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const proceeded = useRef(false)
  const titleId = useId()
  const continueOnce = () => {
    if (proceeded.current) return
    proceeded.current = true
    onContinue()
  }
  const autoContinue = useEffectEvent(continueOnce)

  useLayoutEffect(() => {
    const element = dialog.current
    if (!element) return
    if (!embedded) {
      element.showModal?.()
      if (!element.open) element.setAttribute('open', '')
    }
    frame.current?.focus({ preventScroll: true })
    return () => {
      if (!embedded) {
        element.close?.()
        element.removeAttribute('open')
      }
    }
  }, [embedded])

  useEffect(() => {
    if (still) return
    const timer = window.setTimeout(() => autoContinue(), elapsed)
    return () => window.clearTimeout(timer)
  }, [elapsed, still])

  return (
    <dialog
      ref={dialog}
      className="role-film"
      data-embedded={embedded || undefined}
      open={embedded || undefined}
      data-role-cinematic={roleId}
      data-still={still || undefined}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        continueOnce()
      }}
    >
      <div className="role-film__frame" ref={frame} tabIndex={-1}>
        <div className="role-film__stage" aria-hidden="true">
          {!still && (
            <div className="role-film__opening">
              <img className="role-film__plate" src={media.wide} alt="" draggable={false} />
            </div>
          )}
          <div className="role-film__detail">
            <img
              className="role-film__plate"
              src={roleId === 'dark-angel' ? media.wide : media.detail}
              alt=""
              draggable={false}
            />
            <Detail roleId={roleId} media={media} />
            <div className="role-film__effect" />
          </div>
        </div>
        <div className="role-film__grade" aria-hidden="true" />
        <footer className="role-film__controls">
          <h2 id={titleId}>{t(CASTLE_ROLE_CATALOG[roleId].title)}</h2>
          <BetrayalsCinematicSkipButton
            ariaLabel={t(still ? 'Continue' : 'Skip cinematic')}
            indicator={still ? 'forward' : 'close'}
            label={t(still ? 'Continue' : 'Skip')}
            onClick={continueOnce}
          />
        </footer>
      </div>
    </dialog>
  )
}
