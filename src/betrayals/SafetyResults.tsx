import { useEffect, useRef, useState } from 'react'
import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'
import { formatTiltLabyrinthScore } from '../components/TiltLabyrinthComp/formatTiltLabyrinthScore'
import { getGame } from '../minigames/registry'
import { getAdAvailabilityMessage } from '../services/ads/adAvailability'
import { useRewardedAd } from '../services/ads/useRewardedAd'
import type { safetyResultsFor } from './challenges'
import './safety-results.css'

const score = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 })
const survivalTime = new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 })

export function SafetyResults({
  rows,
  publicResults,
  gameKey,
  rewardedReveal,
  onRevealWinners,
  onComplete,
}: {
  rows: ReturnType<typeof safetyResultsFor>
  publicResults: boolean
  gameKey?: string
  rewardedReveal?: boolean
  onRevealWinners?: () => Promise<boolean>
  onComplete: () => void
}) {
  const { t } = useBetrayalsLanguage()
  const timed = gameKey === 'tiltLabyrinth'
  const pressurePlank = gameKey === 'pressurePlank'
  const formatScore = timed
    ? formatTiltLabyrinthScore
    : pressurePlank
      ? survivalTime.format
      : score.format
  const finishedScores = rows.filter(({ forfeited }) => !forfeited).map(({ score }) => score)
  const pressurePlankTie = pressurePlank && new Set(finishedScores).size < finishedScores.length
  const name = gameKey ? getGame(gameKey)?.title : undefined
  const chainOfGreed = gameKey === 'chainOfGreed'
  const finishOrderDiffers = finishedScores.some(
    (value, index) =>
      index > 0 &&
      (timed || pressurePlank
        ? value < finishedScores[index - 1]
        : value > finishedScores[index - 1])
  )
  const ref = useRef<HTMLDialogElement>(null)
  const ad = useRewardedAd()
  const claiming = useRef(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string>()
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (typeof dialog.showModal === 'function') {
      dialog.showModal()
      return () => dialog.close()
    }
    dialog.setAttribute('open', '')
  }, [])

  async function revealWinners() {
    if (!onRevealWinners || claiming.current) return
    claiming.current = true
    setBusy(true)
    setNotice(undefined)
    try {
      if (!(await ad.request('betrayals_reveal_shield_winners'))) {
        setNotice(getAdAvailabilityMessage() ?? 'The ad did not finish. You can try again.')
      } else if (!(await onRevealWinners())) {
        setNotice('The season has moved on. This reward is no longer available.')
      }
    } catch {
      setNotice('The reward could not be applied. Please try again.')
    } finally {
      claiming.current = false
      setBusy(false)
    }
  }

  return (
    <dialog
      ref={ref}
      className="betrayals-safety-results"
      aria-labelledby="betrayals-safety-results-title"
      onCancel={(event) => {
        event.preventDefault()
        onComplete()
      }}
    >
      <header>
        <h2 id="betrayals-safety-results-title">{t('Safety Challenge results')}</h2>
        {name && <p>{t(name)}</p>}
        {chainOfGreed ? (
          <p>
            {t(
              "The highest final-round bank wins. Other places follow elimination order. Banks are shown for each guest's last round."
            )}
          </p>
        ) : finishOrderDiffers ? (
          <p>
            {t('Finish order follows the challenge outcome. The raw score is shown separately.')}
          </p>
        ) : null}
        <p>
          {t(
            publicResults
              ? 'These standings show who won the Night Shields. Players can pass them on privately before the first vote.'
              : 'Night Shields can be passed on in Social before the first vote.'
          )}
        </p>
        {pressurePlankTie && (
          <p>
            {t('Tied times are ranked by stability, then time in the green zone, then a draw.')}
          </p>
        )}
        {rewardedReveal && (
          <p role="status">{t('You privately revealed the Night Shield winners.')}</p>
        )}
      </header>
      <div
        className="betrayals-safety-results__scores"
        role="region"
        aria-label={t('Standings')}
        tabIndex={0}
      >
        <table>
          <thead>
            <tr>
              <th scope="col">{t('Contestant')}</th>
              <th scope="col">{t('Finish')}</th>
              <th scope="col">
                {t(
                  timed
                    ? 'Adjusted time'
                    : pressurePlank
                      ? 'Time (s)'
                      : chainOfGreed
                        ? 'Round bank'
                        : 'Raw score'
                )}
              </th>
              <th scope="col">{t('Shield')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.place} data-own={row.own || undefined}>
                <th scope="row">{row.name ?? <span aria-label={t('Hidden')}>✦✦✦</span>}</th>
                <td>{row.forfeited ? '—' : row.place}</td>
                <td>{row.forfeited ? t('Forfeit') : formatScore(row.score)}</td>
                <td aria-label={row.shield === undefined ? t('Shield result hidden') : undefined}>
                  {row.shield ? t('Won') : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <footer aria-busy={busy || undefined}>
        {notice && <p role="status">{t(notice)}</p>}
        {onRevealWinners && (
          <button
            className="betrayals-inline-action"
            type="button"
            onClick={() => void revealWinners()}
            disabled={busy}
          >
            {t(busy ? 'Opening ad.' : 'Watch ad to reveal shield winners')}
          </button>
        )}
        <button className="betrayals-primary" type="button" onClick={onComplete}>
          {t('Continue')}
        </button>
      </footer>
    </dialog>
  )
}
