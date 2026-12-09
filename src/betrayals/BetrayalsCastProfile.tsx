import { useEffect, useRef } from 'react'
import { getById } from '../data/houseguests'
import { castProfilesBg } from './localization/castProfilesBg'
import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'
import type { Contestant } from './run'
import './betrayalsCastProfile.css'

export function BetrayalsCastProfile({
  guest,
  bio,
  confidence,
  onDiscuss,
  onClose,
}: {
  guest: Contestant
  bio?: string
  confidence?: string
  onDiscuss?: () => void
  onClose: () => void
}) {
  const { t, language } = useBetrayalsLanguage()
  const profile = getById(guest.id)
  const details = (language === 'bg' && castProfilesBg[guest.id]) || profile
  const dialog = useRef<HTMLDialogElement>(null)
  const pressedInProfile = useRef(false)

  useEffect(() => {
    const node = dialog.current
    if (!node) return
    const opener = document.activeElement
    node.showModal()
    return () => {
      node.close()
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true })
    }
  }, [])

  return (
    <dialog
      ref={dialog}
      className="betrayals-utility-dialog betrayals-cast-profile"
      aria-labelledby="betrayals-cast-profile-name"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onPointerDownCapture={() => {
        pressedInProfile.current = true
      }}
      onPointerCancelCapture={() => {
        pressedInProfile.current = false
      }}
      onClickCapture={(event) => {
        // A long press can open the dialog before the browser delivers its click.
        if (event.detail > 0 && !pressedInProfile.current) {
          event.preventDefault()
          event.stopPropagation()
        }
        pressedInProfile.current = false
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="betrayals-utility-dialog__inner">
        <header className="betrayals-cast-profile__header">
          {guest.portrait && <img src={guest.portrait} alt="" draggable={false} />}
          <div className="betrayals-cast-profile__identity">
            <h2 id="betrayals-cast-profile-name">{details?.fullName ?? guest.name}</h2>
            {details?.location && <p>{details.location}</p>}
          </div>
          <button
            type="button"
            className="betrayals-utility-dialog__close"
            aria-label={t('Close')}
            onClick={onClose}
          >
            ×
          </button>
        </header>
        {profile && details && (
          <dl className="betrayals-cast-profile__details">
            <div>
              <dt>{t('Age')}</dt>
              <dd>{profile.age}</dd>
            </div>
            <div>
              <dt>{t('Occupation')}</dt>
              <dd>{details.profession}</dd>
            </div>
          </dl>
        )}
        {bio && <p className="betrayals-cast-profile__bio">{t(bio)}</p>}
        {confidence && (
          <section aria-label={t('What they shared')} className="betrayals-cast-profile__memory">
            <h3>{t('What they shared')}</h3>
            <blockquote>{t(confidence)}</blockquote>
          </section>
        )}
        {onDiscuss && (
          <button type="button" className="betrayals-primary" onClick={onDiscuss}>
            {t('Talk privately')}
          </button>
        )}
      </div>
    </dialog>
  )
}
