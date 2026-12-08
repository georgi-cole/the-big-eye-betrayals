import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react'
import { BetrayalsBroadcast } from './BetrayalsBroadcast'
import { CinematicPortraitVerdict } from './CinematicScene'
import BetrayalsCinematicSkipButton from './BetrayalsCinematicSkipButton'
import GameButton from '../components/GameButton/GameButton'
import GameBackButton from '../components/ui/GameBackButton/GameBackButton'
import { DarkForestExile, FOREST_EXILE_MS } from './DarkForestExile'
import { DarkForestFilm } from './DarkForestFilm'
import { ForestCaption } from './ForestCinema'
import { useForestCinema } from './forestCinemaContext'
import {
  FOREST_LOYAL_MOON_GRADE,
  FOREST_LOYAL_REVEAL_MS,
  FOREST_WINNER_SHOT_MS,
  forestLoyalPortraitCenter,
} from './darkForestCamera'
import { BETRAYALS_REWARD_AMOUNTS } from './economy'
import { forestPlates, forestPortrait } from './finaleFilmMedia'
import type { FinaleFilmImages, ForestMember, ForestOutcome } from './finaleFilmMedia'
import type { EndVote } from './run'
import { fireButtonCopy, fireInstructions, fireVerdictCopy, type FireRules } from './fireRules'
import {
  translateBetrayals,
  useBetrayalsLanguage,
  type BetrayalsLanguage,
} from './localization/useBetrayalsLanguage'
import './ceremonyActions.css'
import './DarkForestCeremony.css'
import './FinaleFilmOverlays.css'

const base = import.meta.env.BASE_URL + 'assets/'
const eye = base + 'ceremonies/shared/shock-eye-seal.webp'
const letter = base + 'betrayals/wax-envelope.webp'
const council = base + 'betrayals/council.jpg'
const reward = '+' + BETRAYALS_REWARD_AMOUNTS.seasonWinner.toLocaleString('en-US') + ' Eyeros'

function FinaleWindow({
  label,
  phase,
  onBack,
  children,
}: {
  label: string
  phase: string
  onBack?: () => void
  children: ReactNode
}) {
  const { t } = useBetrayalsLanguage()
  const dialog = useRef<HTMLDialogElement>(null)
  const inCinema = useForestCinema()
  const Window = inCinema ? 'section' : 'dialog'
  useLayoutEffect(() => {
    const element = dialog.current
    element?.showModal?.()
    if (!element?.open) element?.setAttribute('open', '')
    return () => element?.close?.()
  }, [])
  return (
    <Window
      ref={inCinema ? undefined : dialog}
      className="dark-forest finale-window"
      aria-label={t(label)}
      data-finale-stage={phase}
      onCancel={(event) => {
        event.preventDefault()
        if (!inCinema) onBack?.()
      }}
    >
      <div className="dark-forest__frame finale-window__frame">{children}</div>
    </Window>
  )
}

type FilmGate =
  | { kind: 'loading'; progress: number }
  | { kind: 'letter' }
  | { kind: 'offline'; retry: () => void; watchWithout: () => void }

export function FinaleFilmGate({ state, onBack }: { state: FilmGate; onBack?: () => void }) {
  const { t } = useBetrayalsLanguage()
  return (
    <FinaleWindow phase={state.kind} label="Finale cinematics" onBack={onBack}>
      <section className="finale-load">
        <h2>
          The Big Eye <span>Betrayals</span>
        </h2>
        <div className="finale-load__mark" aria-hidden="true">
          <img className="finale-load__eye" src={eye} alt="" />
          <img className="finale-load__letter" src={letter} alt="" />
        </div>
        {state.kind !== 'offline' && (
          <div className="finale-load__track">
            <progress
              aria-label={t('Loading finale cinematics')}
              value={state.kind === 'loading' ? state.progress : 1}
              max={1}
            />
            <p>{t('Loading the finale')}</p>
          </div>
        )}
        {state.kind === 'offline' && (
          <>
            <p role="status">{t('Connect to the internet to watch the cinematic finale?')}</p>
            <div className="finale-load__actions">
              <GameButton
                variant="secondary_wide"
                label={t('Retry connection')}
                onClick={state.retry}
              />
              <GameButton
                variant="secondary_wide"
                label={t('Continue without cinematics')}
                onClick={state.watchWithout}
              />
            </div>
          </>
        )}
        {onBack && (
          <GameBackButton className="finale-window__back" label={t('Back')} onClick={onBack} />
        )}
      </section>
    </FinaleWindow>
  )
}

export function ForestExile({
  guest,
  images,
  onContinue,
}: {
  guest: ForestMember
  images: FinaleFilmImages
  onContinue: () => void
}) {
  const { t } = useBetrayalsLanguage()
  const [walkFinished, setWalkFinished] = useState(false)
  useEffect(() => {
    const timer = window.setTimeout(() => setWalkFinished(true), FOREST_EXILE_MS)
    return () => window.clearTimeout(timer)
  }, [])

  return (
    <FinaleWindow label={t('{name} leaves the forest', { name: guest.name })} phase="exile">
      {walkFinished ? (
        <div className="finale-window__departure">
          <CinematicPortraitVerdict subject={guest} stamp="banished" showName={false} />
          <div className="finale-window__caption finale-window__caption--departure">
            <ForestCaption>
              <h2>{t('{name} is banished', { name: guest.name })}</h2>
              <p>{t('Their role stays sealed until the final reveal.')}</p>
            </ForestCaption>
            <button
              type="button"
              className="betrayals-ceremony-action--primary"
              onClick={onContinue}
            >
              {t('Continue')}
            </button>
          </div>
        </div>
      ) : (
        <DarkForestExile guest={guest} images={images} />
      )}
    </FinaleWindow>
  )
}

export type ForestBallotControls = {
  targets: readonly string[]
  selected?: string
  onSelect: (id: string) => void
  label: string
  disabled?: boolean
  onSubmit: () => void
  count?: ReactNode
  runoff?: boolean
}

export function ForestBallot({
  guests,
  controls,
  onContinue,
}: {
  guests: readonly ForestMember[]
  controls?: ForestBallotControls
  onContinue?: () => void
}) {
  const { t } = useBetrayalsLanguage()
  const title = controls?.runoff ? 'Runoff' : 'Round Table'
  const candidates = guests.filter(({ id }) => controls?.targets.includes(id))
  const instruction = !controls
    ? 'The fire is still burning. The guests must vote to banish one more person.'
    : controls.count
      ? 'The votes are sealed. The banished guest keeps their role hidden.'
      : controls.runoff
        ? 'The ballot tied. Choose among the tied guests.'
        : candidates.length
          ? 'Choose one guest to banish. Their role stays sealed.'
          : 'The remaining guests are ready to cast their votes.'
  return (
    <FinaleWindow label={title} phase={controls ? 'ballot' : 'table'}>
      <div className="dark-forest__picture finale-window__table-art" aria-hidden="true">
        <img src={council} alt="" />
      </div>
      <header className="finale-window__title">
        <h2>{t(title)}</h2>
      </header>
      <div className="finale-window__ballot">
        <ForestCaption>
          <p>{t(instruction)}</p>
        </ForestCaption>
        {controls?.count ??
          (candidates.length > 0 && (
            <div
              className="finale-window__candidates"
              role="group"
              aria-label={t('Choose a guest')}
            >
              {candidates.map(({ id, name, portrait }) => (
                <button
                  key={id}
                  type="button"
                  className="betrayals-ceremony-action--compact"
                  aria-pressed={controls?.selected === id}
                  onClick={() => controls?.onSelect(id)}
                >
                  {portrait && <img src={portrait} alt="" />}
                  <span>{name}</span>
                </button>
              ))}
            </div>
          ))}
        <button
          type="button"
          className="betrayals-ceremony-action--primary"
          disabled={controls?.disabled}
          onClick={controls?.onSubmit ?? onContinue}
        >
          {t(controls?.label ?? 'Continue')}
        </button>
      </div>
    </FinaleWindow>
  )
}

function TraitorsRevealed({ traitors }: { traitors: ForestOutcome['traitors'] }) {
  const { t } = useBetrayalsLanguage()
  if (!traitors.length) return null
  return (
    <div className="finale-window__traitors">
      <p>{t('Betrayers revealed')}</p>
      <ul aria-label={t('Betrayers revealed')} role="list">
        {traitors.map(({ id, name }) => (
          <li key={id}>{name}</li>
        ))}
      </ul>
    </div>
  )
}

function VerdictPortrait({
  guest,
  images,
  loyal = false,
}: {
  guest: ForestMember
  images: FinaleFilmImages
  loyal?: boolean
}) {
  const [failedSources, setFailedSources] = useState<string[]>([])
  const art = guest.exit ? undefined : forestPortrait(guest)
  const frame = art ? images.get(art.file)?.src : undefined
  const source = [frame, guest.portrait].find((url) => url && !failedSources.includes(url))
  const film = Boolean(source && source === frame)
  const loyalFilm = loyal && film
  return (
    <div
      className="finale-window__portrait"
      aria-hidden="true"
      data-film={film || undefined}
      data-loyal={loyalFilm || undefined}
    >
      {source ? (
        <img
          key={source}
          src={source}
          alt=""
          decoding="async"
          draggable={false}
          style={
            loyalFilm
              ? { transform: `translateX(-${50 * forestLoyalPortraitCenter(guest.id)}%)` }
              : undefined
          }
          onError={() => setFailedSources((previous) => [...previous, source])}
        />
      ) : (
        <span>{Array.from(guest.name)[0]}</span>
      )}
    </div>
  )
}

function ForestResult({
  outcome,
  images,
  title,
  onEnd,
  endButton,
}: {
  outcome: ForestOutcome
  images: FinaleFilmImages
  title: string
  onEnd: () => void
  endButton: RefObject<HTMLButtonElement | null>
}) {
  const { language, t } = useBetrayalsLanguage()
  return (
    <div className="finale-window__result" data-betrayer={outcome.betrayer}>
      <header className="finale-window__title">
        <h2>{t(title)}</h2>
      </header>
      <div
        className="finale-window__records"
        tabIndex={0}
        role="region"
        aria-label={t('Season results')}
      >
        <div className="finale-window__records-inner">
          <ul className="finale-window__winners" aria-label={t('Winners')} role="list">
            {outcome.winners.map((guest) => (
              <li key={guest.id}>
                <VerdictPortrait guest={guest} images={images} loyal={!outcome.betrayer} />
                <span>{guest.name}</span>
                <small>
                  {outcome.betrayer || outcome.loyalSweep
                    ? formatPayout(outcome.payouts[guest.id], language)
                    : reward}
                </small>
              </li>
            ))}
          </ul>
          {outcome.potBurned && <p>{t('Everyone poured gasoline. No one receives a payout.')}</p>}
          {outcome.loyalSweep && <p>{t('Every Loyal who survived the sweep shares the pot.')}</p>}
          <TraitorsRevealed traitors={outcome.traitors} />
        </div>
      </div>
      <div className="finale-window__actions">
        <button
          ref={endButton}
          type="button"
          className="betrayals-ceremony-action--primary"
          onClick={onEnd}
        >
          {t('The End')}
        </button>
      </div>
    </div>
  )
}

const betrayerRevealMs = 2940
const betrayerWinnerMs = 2650
const identityCueMs = 610

function formatPayout(points: number, language: BetrayalsLanguage): string {
  return translateBetrayals(language, points === 1 ? '{count} point' : '{count} points', {
    count: points.toLocaleString(language === 'bg' ? 'bg-BG' : 'en-US'),
  })
}

type VerdictBeat =
  | { kind: 'build' }
  | { kind: 'winners' }
  | { kind: 'betrayer-winner'; index: number }
  | { kind: 'traitor'; index: number }
  | { kind: 'summary' }

function verdictTiming(beat: VerdictBeat, outcome: ForestOutcome): [number, VerdictBeat] | null {
  switch (beat.kind) {
    case 'build':
      return [FOREST_LOYAL_REVEAL_MS, { kind: 'winners' }]
    case 'winners':
      return [
        FOREST_WINNER_SHOT_MS * Math.max(1, outcome.winners.length),
        outcome.traitors.length ? { kind: 'traitor', index: 0 } : { kind: 'summary' },
      ]
    case 'betrayer-winner':
      return [
        betrayerWinnerMs,
        beat.index + 1 < outcome.winners.length
          ? { kind: 'betrayer-winner', index: beat.index + 1 }
          : { kind: 'summary' },
      ]
    case 'traitor':
      return [
        betrayerRevealMs,
        beat.index + 1 < outcome.traitors.length
          ? { kind: 'traitor', index: beat.index + 1 }
          : { kind: 'summary' },
      ]
    case 'summary':
      return null
  }
}

export function ForestVictory({
  outcome,
  images,
  onReveal,
  onEnd,
}: {
  outcome: ForestOutcome
  images: FinaleFilmImages
  onReveal: () => void
  onEnd: () => void
}) {
  const [beat, setBeat] = useState<VerdictBeat>(() => {
    if (outcome.potBurned) return { kind: 'summary' }
    if (!outcome.betrayer) return { kind: 'build' }
    return outcome.winners.length ? { kind: 'betrayer-winner', index: 0 } : { kind: 'summary' }
  })
  const [featuredWinner, setFeaturedWinner] = useState<string>()
  const { t } = useBetrayalsLanguage()
  const [namedPortrait, setNamedPortrait] = useState(-1)
  const signalled = useRef(false)
  const returnFocus = useRef(false)
  const endButton = useRef<HTMLButtonElement>(null)
  const revealed = beat.kind !== 'build'
  const signalReveal = useEffectEvent(onReveal)
  const timingForBeat = useEffectEvent((current: VerdictBeat) => verdictTiming(current, outcome))

  useEffect(() => {
    const timing = timingForBeat(beat)
    if (!timing) return
    const [delay, next] = timing
    const timer = window.setTimeout(() => setBeat(next), delay)
    return () => window.clearTimeout(timer)
  }, [beat])

  useEffect(() => {
    if (beat.kind !== 'traitor' && beat.kind !== 'betrayer-winner') return
    const timer = window.setTimeout(() => setNamedPortrait(beat.index), identityCueMs)
    return () => window.clearTimeout(timer)
  }, [beat])

  useEffect(() => {
    if (!revealed || signalled.current) return
    signalled.current = true
    signalReveal()
  }, [revealed])

  useLayoutEffect(() => {
    if (beat.kind === 'summary' && returnFocus.current) endButton.current?.focus()
  }, [beat.kind])

  const title = outcome.potBurned
    ? 'The pot burns'
    : outcome.betrayer
      ? 'The Betrayers win'
      : 'The Loyals win'
  const traitor = beat.kind === 'traitor' ? outcome.traitors[beat.index] : undefined
  const victor = beat.kind === 'betrayer-winner' ? outcome.winners[beat.index] : undefined
  const portraitGuest = victor ?? traitor
  const identityVisible = 'index' in beat && namedPortrait === beat.index
  const finished = beat.kind === 'summary'
  const wide = images.get(
    outcome.betrayer || outcome.potBurned ? forestPlates.betrayal : forestPlates.victory
  )
  const featured = outcome.winners.find(({ id }) => id === featuredWinner)

  function skip() {
    returnFocus.current = true
    setBeat({ kind: 'summary' })
  }

  return (
    <FinaleWindow
      label={revealed ? title : 'The final verdict'}
      phase={victor ? 'betrayer-winner' : traitor ? 'traitor' : finished ? 'result' : 'victory'}
    >
      {portraitGuest ? (
        <div
          key={'portrait-' + portraitGuest.id}
          className="finale-window__unmask-art dark-forest__picture"
          data-archive={portraitGuest.exit ? true : undefined}
          data-winner={victor ? true : undefined}
          aria-hidden="true"
        >
          {portraitGuest.exit && (
            <img className="finale-window__archive-room" src={council} alt="" />
          )}
          <VerdictPortrait guest={portraitGuest} images={images} />
        </div>
      ) : finished ? (
        <div className="dark-forest__picture finale-window__verdict-art" aria-hidden="true">
          {wide && (
            <img
              src={wide.src}
              alt=""
              style={{ filter: outcome.betrayer ? undefined : FOREST_LOYAL_MOON_GRADE }}
            />
          )}
        </div>
      ) : (
        <DarkForestFilm
          images={images}
          shotKey="victory"
          onFeatured={setFeaturedWinner}
          shot={{ kind: 'victory', guests: outcome.winners }}
        />
      )}
      {beat.kind === 'winners' && (
        <div className="finale-window__winner-shot">
          <header className="finale-window__title">
            <h2>{t(title)}</h2>
          </header>
          {featured && (
            <p className="finale-window__featured" key={featured.id}>
              {featured.name}
            </p>
          )}
        </div>
      )}
      <div className="finale-window__announce" role="status" aria-atomic="true">
        {revealed &&
          (identityVisible && portraitGuest
            ? t('Betrayer revealed: {name}', { name: portraitGuest.name })
            : t(title))}
      </div>
      {portraitGuest && identityVisible && (
        <section className="finale-window__identity" key={'caption-' + portraitGuest.id}>
          <ForestCaption>
            <p>{t(victor ? 'Betrayer' : 'Betrayer revealed')}</p>
            <h2>{portraitGuest.name}</h2>
            {portraitGuest.exit && (
              <span>
                {portraitGuest.exit.cause === 'banished' ? 'Banished' : 'Eliminated'} · Day{' '}
                {portraitGuest.exit.day}
              </span>
            )}
          </ForestCaption>
        </section>
      )}
      {finished ? (
        <ForestResult
          outcome={outcome}
          images={images}
          title={title}
          onEnd={onEnd}
          endButton={endButton}
        />
      ) : (
        <BetrayalsCinematicSkipButton
          ariaLabel={t('Skip to results')}
          label={t('Skip')}
          onClick={skip}
        />
      )}
    </FinaleWindow>
  )
}

type BroadcastScene =
  | {
      kind: 'decision'
      rules?: FireRules
      canVote?: boolean
      onVote: (vote: EndVote['choice']) => void
      onBack: () => void
    }
  | {
      kind: 'votes'
      rules?: FireRules
      guests: readonly ForestMember[]
      votes: readonly EndVote[]
      onContinue: () => void
    }
  | { kind: 'table'; onContinue: () => void }
  | { kind: 'exile'; guest: ForestMember; onContinue: () => void }
  | { kind: 'result'; outcome: ForestOutcome; onReveal: () => void; onContinue: () => void }

export function FinaleBroadcast({ scene }: { scene: BroadcastScene }) {
  const { language, t } = useBetrayalsLanguage()
  const [step, setStep] = useState(0)
  const reveal = useEffectEvent(() => {
    if (scene.kind === 'result') scene.onReveal()
  })
  useEffect(() => {
    reveal()
  }, [])
  let title = 'Dark Forest'
  let message: ReactNode
  let detail: ReactNode
  let actions: ReactNode

  if (scene.kind === 'decision') {
    const rules = scene.rules ?? 'standard'
    const choices = fireButtonCopy(rules)
    message = fireInstructions(rules)
    actions = (
      <>
        {scene.canVote === false ? (
          <button type="button" onClick={() => scene.onVote('end')}>
            {t('Watch the ceremony')}
          </button>
        ) : (
          <>
            <button type="button" aria-label={t(choices.water)} onClick={() => scene.onVote('end')}>
              {t('Water')}
            </button>
            {rules !== 'loyal-sweep' && (
              <button
                type="button"
                aria-label={t(choices.gasoline)}
                onClick={() => scene.onVote('banish')}
              >
                {t('Gasoline')}
              </button>
            )}
          </>
        )}
        <button type="button" className="finale-window__back" onClick={scene.onBack}>
          {t('Back')}
        </button>
      </>
    )
  } else if (scene.kind === 'votes') {
    const vote = scene.votes[step]
    const verdict = fireVerdictCopy(scene.rules ?? 'standard', scene.votes)
    if (vote) {
      const name = scene.guests.find(({ id }) => id === vote.voterId)?.name ?? 'A guest'
      message = t(vote.choice === 'end' ? '{name} pours water.' : '{name} pours gasoline.', {
        name,
      })
      actions = (
        <button type="button" onClick={() => setStep(step + 1)}>
          {t('Next')}
        </button>
      )
    } else {
      title = verdict.title
      message = verdict.detail
      actions = (
        <button type="button" onClick={scene.onContinue}>
          {t(verdict.action)}
        </button>
      )
    }
  } else if (scene.kind === 'table') {
    title = 'Final banishment'
    message = 'The guests return to the Round Table. The banished guest’s role will stay sealed.'
    actions = (
      <button type="button" onClick={scene.onContinue}>
        {t('Continue')}
      </button>
    )
  } else if (scene.kind === 'exile') {
    title = 'The last banishments'
    message = t('{name} is banished. Their role stays sealed.', { name: scene.guest.name })
    actions = (
      <button type="button" onClick={scene.onContinue}>
        {t('Continue')}
      </button>
    )
  } else {
    const { outcome } = scene
    title = outcome.potBurned
      ? 'The pot burns'
      : outcome.betrayer
        ? 'The Betrayers win'
        : 'The Loyals win'
    message = outcome.potBurned
      ? 'Everyone poured gasoline. No one receives a payout.'
      : outcome.winners
          .map(({ id, name }) =>
            outcome.betrayer ? name + ' · ' + formatPayout(outcome.payouts[id], language) : name
          )
          .join(' · ')
    detail = (
      <>
        {!outcome.betrayer && !outcome.potBurned && !outcome.loyalSweep && (
          <p>{t('{reward} for each winner', { reward })}</p>
        )}
        {outcome.loyalSweep && <p>{t('Every Loyal who survived the sweep shares the pot.')}</p>}
        <TraitorsRevealed traitors={outcome.traitors} />
      </>
    )
    actions = (
      <button
        type="button"
        className="betrayals-ceremony-action--primary"
        onClick={scene.onContinue}
      >
        {t('The End')}
      </button>
    )
  }

  return (
    <FinaleWindow
      label="Dark Forest broadcast"
      phase="broadcast"
      onBack={scene.kind === 'decision' ? scene.onBack : undefined}
    >
      <section className="finale-window__broadcast" data-betrayals-motion="reduced">
        <BetrayalsBroadcast
          title={title}
          message={message}
          detail={detail}
          art={council}
          mode="finale"
        />
        <div className="finale-window__actions">{actions}</div>
      </section>
    </FinaleWindow>
  )
}
