import { useEffect, useRef, useState } from 'react'
import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'
import { getPlayerSafety } from '../safety/playerSafety'
import { getAdAvailabilityMessage } from '../services/ads/adAvailability'
import { hasAdMobPrivacyOptions } from '../services/ads/admobBridge'
import { AdvertisingPrivacyControls } from '../services/ads/AdvertisingPrivacy'
import { useRewardedAd } from '../services/ads/useRewardedAd'
import { IS_BETRAYALS_QA_BUILD } from './qaBuild'
import './betrayals-reward-actions.css'

type RewindAction = {
  rewindTarget: 'day' | 'table' | 'final-challenge' | 'challenge'
  onClaim: () => Promise<boolean>
  onLeave: () => Promise<string | undefined>
  previewRewardedAd?: boolean
  interrupted?: boolean
  motion?: 'reduced'
}

const rewindCopy = {
  day: {
    action: 'Rewind to dawn',
    detail: 'Watch an ad to return to dawn. Leaving ends your stay in the castle.',
  },
  table: {
    action: 'Rewind to Round Table',
    detail: 'Watch an ad to return to the Round Table. Leaving ends your stay in the castle.',
  },
  'final-challenge': {
    action: 'Replay the final challenge',
    detail: 'Watch an ad to replay the final challenge. Leaving ends your stay in the castle.',
  },
  challenge: {
    action: 'Reverse time',
    detail:
      'You finished last. Watch an ad to replay this challenge once before the result is locked in.',
  },
} as const

export function BetrayalsRewardActions({
  rewindTarget,
  onClaim,
  onLeave,
  interrupted,
  motion,
  previewRewardedAd,
}: RewindAction) {
  const { t } = useBetrayalsLanguage()
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const ad = useRewardedAd()
  const simulateReward = IS_BETRAYALS_QA_BUILD && previewRewardedAd
  const redeeming = useRef(false)
  const [active, setActive] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [notice, setNotice] = useState<string>()
  const [showPrivacy, setShowPrivacy] = useState(false)
  const [offerPrivacy, setOfferPrivacy] = useState(false)

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    element.showModal()
    return () => element.close()
  }, [])

  useEffect(() => {
    heading.current?.focus()
  }, [showPrivacy])

  async function redeem() {
    if (redeeming.current) return
    if (!simulateReward && !getPlayerSafety()) {
      setShowPrivacy(true)
      return
    }
    redeeming.current = true
    setNotice(undefined)
    setOfferPrivacy(false)
    setActive(true)
    try {
      const earned =
        simulateReward ||
        (await ad.request(rewindTarget === 'challenge' ? 'competition_retry' : 'betrayals_rewind'))
      if (!earned) {
        const unavailable = getAdAvailabilityMessage()
        setNotice(unavailable ?? 'The ad did not finish. You can try again.')
        setOfferPrivacy(
          Boolean(unavailable) && getPlayerSafety()?.ageBand === 'adult' && hasAdMobPrivacyOptions()
        )
      } else if (!(await onClaim())) {
        setNotice('The season has moved on. This reward is no longer available.')
      }
    } catch {
      setNotice('The reward could not be applied. Please try again.')
    } finally {
      redeeming.current = false
      setActive(false)
    }
  }

  const copy = rewindCopy[rewindTarget]
  const busy = active || leaving
  const challenge = rewindTarget === 'challenge'
  const title = interrupted ? 'Replay interrupted' : challenge ? 'Last place' : 'A second chance'
  const detail = interrupted
    ? 'Your replay was interrupted. You can keep the result of your first attempt.'
    : copy.detail
  return (
    <dialog
      ref={dialog}
      className={`betrayals-utility-dialog betrayals-leave${challenge ? ' betrayals-challenge-rewind' : ''}`}
      data-betrayals-motion={motion}
      aria-labelledby="betrayals-rewind-title"
      aria-describedby={showPrivacy ? undefined : 'betrayals-rewind-description'}
      onCancel={(event) => event.preventDefault()}
    >
      <div className="betrayals-utility-dialog__inner">
        <header className="betrayals-utility-dialog__header">
          <h2 ref={heading} id="betrayals-rewind-title" tabIndex={-1}>
            {t(showPrivacy ? 'Advertising privacy' : title)}
          </h2>
        </header>
        {showPrivacy ? (
          <div className="betrayals-rewind__privacy player-safety player-safety--betrayals">
            <AdvertisingPrivacyControls betrayals insideReward />
            <button
              type="button"
              className="player-safety__secondary"
              onClick={() => {
                const record = getPlayerSafety()
                setNotice(record ? (getAdAvailabilityMessage() ?? undefined) : undefined)
                setShowPrivacy(false)
              }}
            >
              {t('Back to rewind')}
            </button>
          </div>
        ) : (
          <>
            <p id="betrayals-rewind-description">{t(detail)}</p>
            {notice && <p role="alert">{t(notice)}</p>}
            {offerPrivacy && (
              <button
                type="button"
                className="betrayals-inline-action betrayals-rewind__privacy-action"
                onClick={() => setShowPrivacy(true)}
                disabled={busy}
              >
                {t('Advertising privacy')}
              </button>
            )}
            <div
              className="betrayals-leave__actions betrayals-leave__actions--stacked"
              aria-busy={busy || undefined}
            >
              {!interrupted && (
                <button
                  type="button"
                  className="betrayals-primary"
                  disabled={busy}
                  onClick={() => void redeem()}
                >
                  {t(active ? 'Opening ad…' : copy.action)}
                </button>
              )}
              <button
                type="button"
                className="betrayals-inline-action"
                disabled={busy}
                onClick={async () => {
                  setLeaving(true)
                  setNotice(await onLeave())
                  setLeaving(false)
                }}
              >
                {t(challenge ? 'Keep this result' : 'Leave the castle')}
              </button>
            </div>
          </>
        )}
      </div>
    </dialog>
  )
}
