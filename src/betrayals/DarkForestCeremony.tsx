import {
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import BetrayalsCinematicSkipButton from './BetrayalsCinematicSkipButton'
import { SoundManager } from '../services/sound/SoundManager'
import { DarkForestFilm } from './DarkForestFilm'
import { ForestCaption } from './ForestCinema'
import { useForestCinema } from './forestCinemaContext'
import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'
import {
  forestHeatAfter,
  forestVoteTiming,
  FOREST_OPENING_MS,
  FOREST_VOTE_CAPTION_DELAY_MS,
} from './darkForestCamera'
import {
  forestPerformanceSource,
  type FinaleFilmImages,
  type ForestMember,
} from './finaleFilmMedia'
import { forestPerformanceFile } from './darkForestPerformance'
import type { EndVote } from './run'
import {
  fireButtonCopy,
  fireInstructions,
  fireVerdict,
  fireVerdictCopy,
  type FireRules,
} from './fireRules'
import './DarkForestCeremony.css'

type CeremonyProps = {
  guests: readonly ForestMember[]
  images: FinaleFilmImages
  rules?: FireRules
  playPour?: (choice: EndVote['choice'], signal: AbortSignal) => void
  performanceSource?: typeof forestPerformanceSource
} & (
  | {
      votes?: never
      onVote: (choice: EndVote['choice']) => void
      onBack: () => void
      canVote?: boolean
      balanced?: boolean
      statement?: ReactNode
      arriving?: boolean
    }
  | { votes: readonly EndVote[]; onContinue: () => void }
)

export function DarkForestCeremony(props: CeremonyProps) {
  const { t } = useBetrayalsLanguage()
  const { guests, images, votes, rules = 'standard' } = props
  const titleId = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const inCinema = useForestCinema()
  const Window = inCinema ? 'section' : 'dialog'
  const takes = useRef(new Map<string, HTMLVideoElement>())
  const [beat, setBeat] = useState<{ shown: number; performance?: HTMLVideoElement }>({ shown: 0 })
  const { shown, performance } = beat
  const [announced, setAnnounced] = useState(0)
  const [arrivalSettled, setArrivalSettled] = useState(false)
  const total = votes?.length ?? 0
  const complete = Boolean(votes && shown > total)
  const current = complete ? undefined : votes?.[shown - 1]
  const pourChoice = current?.choice
  const guest = guests.find(({ id }) => id === current?.voterId)
  const timing = forestVoteTiming(shown - 1, total, Boolean(performance))
  const { durationMs, fireMs, pourMs } = timing
  const poured = votes?.slice(0, Math.max(0, shown - 1)) ?? []
  const heat = poured.reduce(forestHeatAfter, 0.94)
  const gasolineVotes = votes?.filter(({ choice }) => choice === 'banish') ?? []
  const hasGasoline = gasolineVotes.length > 0
  const continued = fireVerdict(rules, votes ?? []) === 'continue'
  const verdict = fireVerdictCopy(rules, votes ?? [])
  const choices = fireButtonCopy(rules)
  const burntOut = votes && !hasGasoline && shown === total
  const heatAfter = complete
    ? hasGasoline
      ? heat
      : 0
    : current
      ? burntOut
        ? 0
        : forestHeatAfter(heat, current)
      : heat

  useLayoutEffect(() => {
    const element = dialog.current
    element?.showModal?.()
    if (!element?.open) element?.setAttribute('open', '')
    return () => element?.close?.()
  }, [])

  const performanceIds = votes
    ?.map(({ voterId }) => voterId)
    .filter(forestPerformanceFile)
    .join(',')
  const performanceSource = props.performanceSource ?? forestPerformanceSource
  useEffect(() => {
    if (!performanceIds) return
    const clips = new Map<string, HTMLVideoElement>()
    for (const id of performanceIds.split(',')) {
      const source = performanceSource(id)
      if (!source) continue
      const clip = document.createElement('video')
      clip.muted = true
      clip.playsInline = true
      clip.preload = 'auto'
      clip.src = source
      clips.set(id, clip)
    }
    takes.current = clips
    return () => {
      takes.current = new Map()
      for (const clip of clips.values()) clip.removeAttribute('src')
    }
  }, [performanceIds, performanceSource])

  useEffect(() => {
    if (shown > total || !votes?.length) return
    const timer = window.setTimeout(
      () => {
        const nextGuest = votes[shown]?.voterId
        const clip = nextGuest ? takes.current.get(nextGuest) : undefined
        setBeat({
          shown: shown + 1,
          performance: clip && clip.readyState >= 2 ? clip : undefined,
        })
      },
      shown ? durationMs : FOREST_OPENING_MS
    )
    return () => window.clearTimeout(timer)
  }, [durationMs, shown, total, votes])

  const playPour = useEffectEvent((choice: EndVote['choice'], signal: AbortSignal) => {
    if (props.playPour) {
      props.playPour(choice, signal)
      return
    }
    const fuel = choice === 'banish'
    void SoundManager.playSfx(fuel ? 'tv:betrayals_forest_fuel' : 'tv:betrayals_forest_water', {
      signal,
      volume: fuel ? 0.76 : 0.66,
    })
  })
  useEffect(() => {
    if (!pourChoice) return
    const playback = new AbortController()
    const timer = window.setTimeout(() => {
      if (!document.hidden) playPour(pourChoice, playback.signal)
    }, pourMs)
    const caption = window.setTimeout(
      () => setAnnounced(shown),
      fireMs + FOREST_VOTE_CAPTION_DELAY_MS
    )
    return () => {
      window.clearTimeout(timer)
      window.clearTimeout(caption)
      playback.abort()
    }
  }, [fireMs, pourChoice, pourMs, shown])

  const arriving = 'onVote' in props && props.arriving !== false
  useEffect(() => {
    if (!arriving) return
    const timer = window.setTimeout(() => setArrivalSettled(true), 1540)
    return () => window.clearTimeout(timer)
  }, [arriving])

  return (
    <Window
      ref={inCinema ? undefined : dialog}
      className="dark-forest"
      aria-label={complete ? undefined : t('Fire ceremony')}
      aria-labelledby={complete ? titleId : undefined}
      data-arriving={arriving || undefined}
      data-performance={Boolean(performance) || undefined}
      data-phase={complete ? 'verdict' : current ? 'vote' : votes ? 'opening' : 'decision'}
      onCancel={(event) => {
        event.preventDefault()
        if (!inCinema && 'onBack' in props) props.onBack()
      }}
    >
      <div className="dark-forest__frame">
        <DarkForestFilm
          images={images}
          shotKey={votes ? shown : 'choice'}
          shot={{
            kind: 'ceremony',
            guests,
            vote: current,
            timing,
            performance,
            arriving,
            verdict: complete,
            heatBefore: complete ? heatAfter : heat,
            heatAfter,
          }}
        />
        {complete && (
          <header className="dark-forest__header">
            <h2 id={titleId}>{t(verdict.title)}</h2>
          </header>
        )}
        {!('onVote' in props) || !arriving || arrivalSettled ? (
          <div className="dark-forest__controls">
            {'onVote' in props ? (
              <>
                {props.balanced && rules === 'loyal-sweep' ? (
                  <>
                    <ForestCaption>
                      <p>{t(fireInstructions(rules, true))}</p>
                    </ForestCaption>
                    <button
                      type="button"
                      className="betrayals-ceremony-action--primary"
                      onClick={() => props.onVote('end')}
                    >
                      {t('Reveal the winners')}
                    </button>
                  </>
                ) : props.canVote === false ? (
                  <button
                    type="button"
                    className="dark-forest__continue"
                    onClick={() => props.onVote('end')}
                  >
                    {t('Watch the ceremony')}
                  </button>
                ) : (
                  <>
                    <ForestCaption>
                      <p>{t(fireInstructions(rules))}</p>
                    </ForestCaption>
                    {props.statement}
                    <div className="dark-forest__choices">
                      <button
                        type="button"
                        className="betrayals-ceremony-action--secondary"
                        data-choice="water"
                        aria-label={t(choices.water)}
                        onClick={() => props.onVote('end')}
                      >
                        <strong>{t('Water')}</strong>
                        <small>{t(choices.waterHint)}</small>
                      </button>
                      {rules !== 'loyal-sweep' && (
                        <button
                          type="button"
                          className="betrayals-ceremony-action--secondary"
                          data-choice="gasoline"
                          aria-label={t(choices.gasoline)}
                          onClick={() => props.onVote('banish')}
                        >
                          <strong>{t('Gasoline')}</strong>
                          <small>{t(choices.gasolineHint)}</small>
                        </button>
                      )}
                    </div>
                  </>
                )}
                {!inCinema && (
                  <button type="button" className="dark-forest__back" onClick={props.onBack}>
                    {t('Back')}
                  </button>
                )}
              </>
            ) : complete ? (
              <>
                <ForestCaption announce>
                  <p>
                    {continued
                      ? t('Gasoline poured by {names}.', {
                          names: gasolineVotes
                            .map(({ voterId }) => guests.find(({ id }) => id === voterId)?.name)
                            .filter(Boolean)
                            .join(', '),
                        })
                      : t(verdict.detail)}
                  </p>
                </ForestCaption>
                <button
                  type="button"
                  className="betrayals-ceremony-action--primary"
                  onClick={props.onContinue}
                >
                  {t(verdict.action)}
                </button>
              </>
            ) : guest && current && announced === shown ? (
              <ForestCaption announce className="dark-forest__caption" key={current.voterId}>
                <p>
                  {guest.name} <span aria-hidden="true">·</span>{' '}
                  <small data-pour={current.choice}>
                    {t(current.choice === 'end' ? 'Water' : 'Gasoline')}
                  </small>
                </p>
              </ForestCaption>
            ) : null}
          </div>
        ) : null}
        {votes && !complete && (
          <BetrayalsCinematicSkipButton
            ariaLabel={t('Skip to the result')}
            label={t('Skip')}
            onClick={() => setBeat({ shown: total + 1 })}
          />
        )}
      </div>
    </Window>
  )
}
