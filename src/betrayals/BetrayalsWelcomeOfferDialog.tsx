import { useEffect, useRef } from 'react'
import { welcomeCopy } from './firstSeasonOpeningCopy'
import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'

export function BetrayalsWelcomeOfferDialog({
  step,
  reducedMotion,
  onClose,
  onSignIn,
  onCancelOffer,
  onRetry,
  onStandard,
}: {
  step: 'offer' | 'confirm' | 'checking' | 'unavailable'
  reducedMotion: boolean
  onClose: () => void
  onSignIn: () => void
  onCancelOffer: () => void
  onRetry: () => void
  onStandard: () => void
}) {
  const { t } = useBetrayalsLanguage()
  const dialog = useRef<HTMLDialogElement>(null)
  const primary = useRef<HTMLButtonElement>(null)
  const checking = step === 'checking'

  useEffect(() => {
    const node = dialog.current
    if (!node) return
    node.showModal()
    primary.current?.focus()
    return () => node.close()
  }, [])

  const title = step === 'confirm' ? welcomeCopy.confirmTitle : welcomeCopy.offerTitle
  const detail = {
    offer: welcomeCopy.accountOffer,
    confirm: welcomeCopy.confirmStandard,
    checking: welcomeCopy.checking,
    unavailable: welcomeCopy.unavailable,
  }[step]

  return (
    <dialog
      ref={dialog}
      className="betrayals-utility-dialog betrayals-leave betrayals-welcome-offer"
      aria-labelledby="betrayals-welcome-offer-title"
      aria-describedby="betrayals-welcome-offer-detail"
      data-betrayals-motion={reducedMotion ? 'reduced' : undefined}
      onCancel={(event) => {
        event.preventDefault()
        if (!checking) onClose()
      }}
      onClick={(event) => {
        if (!checking && event.target === event.currentTarget) onClose()
      }}
    >
      <div className="betrayals-utility-dialog__inner">
        <header className="betrayals-utility-dialog__header">
          <h2 id="betrayals-welcome-offer-title">{t(title)}</h2>
          {!checking && (
            <button
              type="button"
              className="betrayals-utility-dialog__close"
              aria-label={t('Close')}
              onClick={onClose}
            >
              ×
            </button>
          )}
        </header>
        <p id="betrayals-welcome-offer-detail" role={checking ? 'status' : undefined}>
          {t(detail)}
        </p>
        {!checking && (
          <div className="betrayals-leave__actions betrayals-leave__actions--stacked">
            <button
              ref={primary}
              type="button"
              className="betrayals-ceremony-action--primary"
              onClick={step === 'unavailable' ? onRetry : onSignIn}
            >
              {t(step === 'unavailable' ? welcomeCopy.retry : welcomeCopy.signIn)}
            </button>
            <button
              type="button"
              className="betrayals-ceremony-action--secondary"
              onClick={step === 'offer' ? onCancelOffer : onStandard}
            >
              {t(step === 'offer' ? 'Cancel' : welcomeCopy.standard)}
            </button>
          </div>
        )}
      </div>
    </dialog>
  )
}
