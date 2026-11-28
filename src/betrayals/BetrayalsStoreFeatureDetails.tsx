import { useEffect, useId, useRef, type ReactNode } from 'react'
import { translateBetrayalsCommerceFeedback } from './localization/commerceText'
import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'

const featureDetails = {
  myPulse: {
    details: [
      'Follow your relationships and see the decisions that changed your position in the castle.',
      'Keep witness accounts, commitments and votes together. Save evidence and write private notes to revisit before voting.',
    ],
    access: 'Open My Pulse from Social during a season.',
  },
  realityMode: {
    details: [
      'Read full guest profiles to see personality traits and decide how to approach each guest.',
      'Use advanced moves to investigate, enlist help and negotiate. At the Round Table you can defend a guest or bring evidence into the discussion.',
      'Choose Casual for a lighter social pace or TV Grade for the full experience.',
    ],
    access: 'Choose a Reality Mode preset in Settings before starting a new season.',
  },
  dramaMode: {
    details: [
      'Each new season assigns your role from the active pool. You can start as a standard Loyal or Betrayer, or draw a Castle Role with a secret power.',
      'Some powers influence voting, protect a guest or reveal private information. If your role allows it, you can tell another guest in Social.',
    ],
    access: 'Turn Drama Mode on in Settings before starting a new season.',
  },
  publicMode: {
    details: [
      'The audience awards a Public Shield before the Round Table. The guest who receives it is safe from banishment that day.',
      'The Public Shield changes who can receive votes. Protection from the Conclave comes from a Night Shield or Full Immunity.',
    ],
    access: 'Turn Public Mode on in Settings before starting a new season.',
  },
  noAds: {
    details: [
      'Play without automatic ad breaks during your season.',
      'You can still choose to watch a rewarded ad when the game offers a reward.',
    ],
    access: 'No Ads takes effect automatically after the purchase is restored or completed.',
  },
} as const

export default function FeatureDetailsDialog({
  feature,
  title,
  description,
  icon,
  feedback,
  isError,
  onClose,
  children,
}: {
  feature: keyof typeof featureDetails
  title: string
  description: string
  icon: ReactNode
  feedback: string | null
  isError: boolean
  onClose: () => void
  children: ReactNode
}) {
  const modal = useRef<HTMLDialogElement>(null)
  const close = useRef<HTMLButtonElement>(null)
  const titleId = useId()
  const { t } = useBetrayalsLanguage()
  const { details, access } = featureDetails[feature]

  useEffect(() => {
    const node = modal.current
    if (!node) return
    const previousFocus = document.activeElement
    node.showModal?.()
    if (!node.open) node.setAttribute('open', '')
    close.current?.focus()
    return () => {
      node.close?.()
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        previousFocus.focus({ preventScroll: true })
      }
    }
  }, [])

  return (
    <dialog
      ref={modal}
      className="betrayals-market__feature-dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        event.stopPropagation()
        onClose()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="betrayals-market__feature-dialog-content">
        <button
          ref={close}
          className="betrayals-market__feature-close"
          type="button"
          aria-label={t('Close feature details')}
          onClick={onClose}
        >
          <span aria-hidden="true">×</span>
        </button>
        {icon}
        <h3 id={titleId}>{t(title)}</h3>
        <p>{t(description)}</p>
        <ul>
          {details.map((detail) => (
            <li key={detail}>{t(detail)}</li>
          ))}
        </ul>
        <p className="betrayals-market__feature-access">{t(access)}</p>
        {children}
        {feedback && (
          <p className="betrayals-market__notice" role={isError ? 'alert' : 'status'}>
            {translateBetrayalsCommerceFeedback(feedback, t)}
          </p>
        )}
      </div>
    </dialog>
  )
}
