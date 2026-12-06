import { useEffect, useRef } from 'react'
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
  const { t } = useBetrayalsLanguage()
  const dialog = useRef<HTMLDialogElement>(null)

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
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="betrayals-utility-dialog__inner">
        <header className="betrayals-cast-profile__header">
          {guest.portrait && <img src={guest.portrait} alt="" draggable={false} />}
          <h2 id="betrayals-cast-profile-name">{guest.name}</h2>
          <button
            type="button"
            className="betrayals-utility-dialog__close"
            aria-label={t('Close')}
            onClick={onClose}
          >
            ×
          </button>
        </header>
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
