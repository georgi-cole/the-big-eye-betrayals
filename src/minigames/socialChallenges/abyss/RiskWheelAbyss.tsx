import { useBetrayalsLanguage } from '../../../betrayals/localization/useBetrayalsLanguage'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { MAX_SPINS_PER_TURN } from '../../../features/riskWheel/riskWheelSlice'
import { useCompetitionResultCheckpoint } from '../../competitionResultContext'
import type { GenericMinigameProps } from '../../reactComponents'
import { ChallengePortrait, ChallengeStage } from '../ChallengeStage'
import { getSocialChallengeArtwork } from '../cinematicArtwork'
import { buildChallengeCompletion, getChallengePlayers, socialPreference } from '../shared'
import { useChallengeAudio } from '../useChallengeAudio'
import { AbyssWheel, SECTOR_ANGLE } from './AbyssWheel'
import {
  abyssStandings,
  abyssPrizeEvidence,
  advanceVerdict,
  finishSpins,
  settleHandoffs,
  simulateAbyss,
  spinAbyss,
  spinPlayoff,
  startAbyss,
  type Abyss,
} from './abyssRules'
import './riskWheelAbyss.css'

const CHOICE_MS = 20_000
const SPIN_MS = 820
const ARTWORK = { wheel: 'risk-wheel-abyss.webp' }
const BETRAYALS_ARTWORK = {
  wheel: new URL(
    `${import.meta.env.BASE_URL}assets/betrayals/challenges/${ARTWORK.wheel}`,
    document.baseURI
  ).href,
}
const format = new Intl.NumberFormat(undefined, {
  maximumFractionDigits: 2,
  signDisplay: 'exceptZero',
})
interface PendingSpin {
  next: Abyss
  audio: AbortController
  timer: number
}

export default function RiskWheelAbyss(props: GenericMinigameProps) {
  const { t } = useBetrayalsLanguage()
  const [players] = useState(() => getChallengePlayers(props))
  const [social] = useState(() => props)
  const [presentation] = useState(() => {
    const artwork =
      props.challengeArtwork === 'betrayals'
        ? BETRAYALS_ARTWORK
        : getSocialChallengeArtwork(props.premiumPresentation, ARTWORK, props.challengeArtwork)
    return { artwork: artwork ?? BETRAYALS_ARTWORK, cinematic: Boolean(artwork) }
  })
  const human = players.find(({ isHuman }) => isHuman)?.id
  const [game, setGame] = useState(() =>
    startAbyss(
      players.map(({ id }) => id),
      props.seed ?? 1,
      human
    )
  )
  const [selected, setSelected] = useState<string>()
  const [clock, setClock] = useState<{ game: typeof game; seconds: number }>()
  const [rotation, setRotation] = useState(0)
  const [spinning, setSpinning] = useState(false)
  const pendingSpin = useRef<PendingSpin | null>(null)
  const appPaused = useRef(false)
  const sound = useChallengeAudio('abyss')
  const preference = useMemo(
    () => (from: string, to: string) => socialPreference(social, from, to),
    [social]
  )
  const playerById = useMemo(() => new Map(players.map((player) => [player.id, player])), [players])
  const name = (id: string) => playerById.get(id)?.name ?? id
  const playing = Boolean(human && game.active.includes(human))
  const humanPlayoff = Boolean(human && game.playoff.includes(human))
  const timed = playing && (game.phase === 'spin' || game.phase === 'handoff')
  const time = clock?.game === game ? clock.seconds : CHOICE_MS / 1000

  const settleSpin = useCallback(() => {
    const pending = pendingSpin.current
    if (!pending) return
    pendingSpin.current = null
    window.clearTimeout(pending.timer)
    pending.audio.abort()
    setGame(pending.next)
    setSpinning(false)
  }, [])

  const spin = useCallback(
    (current: Abyss) => {
      if (pendingSpin.current) return
      const next = current.phase === 'playoff' ? spinPlayoff(current) : spinAbyss(current)
      if (next === current) return
      const angle = -((next.landed?.sector ?? 0) + 0.5) * SECTOR_ANGLE
      setRotation((previous) => angle + 360 * Math.ceil((previous + 720 - angle) / 360))
      if (document.hidden || appPaused.current) {
        setGame(next)
        return
      }
      const audio = new AbortController()
      const timer = window.setTimeout(settleSpin, SPIN_MS)
      pendingSpin.current = { next, audio, timer }
      setSpinning(true)
      sound('roll', { signal: audio.signal, durationMs: SPIN_MS })
    },
    [settleSpin, sound]
  )

  useEffect(() => {
    const settleWhileHidden = () => {
      if (document.hidden) settleSpin()
    }
    const pause = () => {
      appPaused.current = true
      settleSpin()
    }
    const resume = () => {
      appPaused.current = false
    }
    document.addEventListener('visibilitychange', settleWhileHidden)
    document.addEventListener('pause', pause)
    document.addEventListener('resume', resume)
    window.addEventListener('pagehide', settleSpin)
    return () => {
      document.removeEventListener('visibilitychange', settleWhileHidden)
      document.removeEventListener('pause', pause)
      document.removeEventListener('resume', resume)
      window.removeEventListener('pagehide', settleSpin)
      const pending = pendingSpin.current
      if (pending) {
        pendingSpin.current = null
        window.clearTimeout(pending.timer)
        pending.audio.abort()
      }
    }
  }, [settleSpin])

  useEffect(() => {
    if (spinning) return
    const deadline = Date.now() + (timed ? CHOICE_MS : 900)
    if (!timed && game.phase !== 'spin') return
    const tick = timed
      ? window.setInterval(() => {
          setClock({ game, seconds: Math.max(0, Math.ceil((deadline - Date.now()) / 1000)) })
        }, 250)
      : undefined
    const timer = window.setTimeout(
      () => {
        if (game.phase === 'spin' && timed) {
          spin(game)
          return
        }
        setGame((current) => {
          if (current !== game) return current
          if (current.phase === 'spin') return finishSpins(current)
          if (current.phase === 'handoff') return settleHandoffs(current, preference)
          return current
        })
      },
      timed ? CHOICE_MS : 900
    )
    return () => {
      window.clearInterval(tick)
      window.clearTimeout(timer)
    }
  }, [game, preference, spin, spinning, timed])

  const result = useMemo(() => {
    if (game.phase !== 'results') return null
    const completion = buildChallengeCompletion(
      abyssStandings(game).map((id) => [id]),
      game.finalScores,
      human,
      'survival'
    )
    return {
      rawValue: completion.rawValue ?? 0,
      partial: false,
      completion: { ...completion, prizeEvidence: abyssPrizeEvidence(game) },
    }
  }, [game, human])
  useCompetitionResultCheckpoint(result)

  const standings = game.phase === 'results' ? abyssStandings(game) : game.active
  const spinLabel = spinning
    ? t('Spinning…')
    : game.phase === 'playoff'
      ? t('Spin playoff')
      : game.spins
        ? t('Spin again')
        : t('Spin the wheel')
  const spinCaption = !spinning && game.spins === 0 ? t('Tap the eye to spin') : spinLabel
  const showWheel = game.phase === 'spin' || (game.phase === 'playoff' && humanPlayoff)
  const playoffScored = Object.keys(game.playoffScores).length > 0
  return (
    <ChallengeStage
      game="abyss"
      title={t('Risk Wheel: Abyss')}
      subtitle={
        game.phase === 'results'
          ? undefined
          : t('Round {round} · {count} remaining', { round: game.round, count: game.active.length })
      }
      background={presentation.artwork.wheel}
      cinematic={presentation.cinematic}
    >
      <div className="abyss-layout" data-phase={game.phase}>
        {timed && (
          <p className="abyss-clock" role="timer" aria-label={t('Seconds remaining')}>
            {time}
            {t('s')}
          </p>
        )}
        {game.phase === 'playoff' && (
          <div className="abyss-playoff">
            <h3>{t('Playoff')}</h3>
            <p className="abyss-playoff__guests">{game.playoff.map(name).join(', ')}</p>
            <p>
              {t(
                'Only the guests tied for the lowest score spin once each. The lowest spin is out. If they tie again, only the tied guests spin again.'
              )}
            </p>
            <p>
              {humanPlayoff
                ? t(
                    'Tap the eye for your playoff spin. VOID and STOP score zero. Negative spins score lower.'
                  )
                : t('VOID and STOP score zero. Negative spins score lower.')}
            </p>
          </div>
        )}
        {showWheel && (
          <div className="abyss-wheel-area">
            <AbyssWheel
              rotation={rotation}
              duration={SPIN_MS}
              spinning={spinning}
              landedSector={game.landed?.sector}
              canSpin={(playing || humanPlayoff) && !spinning}
              spinLabel={spinLabel}
              onSpin={() => spin(game)}
            />
          </div>
        )}
        {game.phase === 'spin' && playing && (
          <>
            <p>
              {MAX_SPINS_PER_TURN - game.spins} {' ' + t('spins left · Balance')}{' '}
              {format.format(game.roundScores[human!])}
            </p>
            <div className="abyss-actions">
              <p aria-hidden="true">{spinCaption}</p>
              {game.spins > 0 && (
                <button
                  type="button"
                  disabled={spinning}
                  onClick={() => setGame(finishSpins(game))}
                >
                  {t('Bank balance')}
                </button>
              )}
            </div>
          </>
        )}
        {game.phase === 'handoff' && (
          <>
            <h3>{t('Pass your balance')}</h3>
            <p>{t('You can pass a gain or a debt. All handoffs are revealed together.')}</p>
            {playing && (
              <p>
                {t('Your balance') + ' '} {format.format(game.roundScores[human!])}
              </p>
            )}
          </>
        )}
        {game.phase === 'verdict' && (
          <>
            <h3>
              {game.out ? t('{p1} is out', { p1: name(game.out) }) : t('The lowest score is tied')}
            </h3>
            {playoffScored ? (
              <ul className="abyss-tally" aria-label={t('Playoff scores')} tabIndex={0}>
                {Object.entries(game.playoffScores).map(([id, score]) => (
                  <li key={id}>
                    {name(id)} · {format.format(score)}
                  </li>
                ))}
              </ul>
            ) : (
              <ul className="abyss-tally" aria-label={t('Balance handoffs')} tabIndex={0}>
                {game.transfers.map(({ from, to, amount }) => (
                  <li key={from}>
                    {name(from)} {' ' + t('sent') + ' '} {format.format(amount)}{' '}
                    {' ' + t('to') + ' '} {name(to)}
                  </li>
                ))}
              </ul>
            )}
            {!game.out && (
              <p>
                {t(
                  playoffScored
                    ? 'Those still tied spin again.'
                    : 'The guests tied for last place must spin to stay in.'
                )}
              </p>
            )}
          </>
        )}
        {result && (
          <h3>
            {name(standings[0])} {' ' + t('wins')}
          </h3>
        )}
        <ul className="abyss-roster" aria-label={t(result ? 'Final standings' : 'Contestants')}>
          {standings.map((id, index) => {
            const player = playerById.get(id)!
            const tone = id === game.out || game.eliminated.includes(id) ? 'out' : 'neutral'
            const portrait = (
              <ChallengePortrait player={player} tone={tone}>
                <span>
                  {result ? `${index + 1}. ` : ''}
                  {format.format((result ? game.finalScores : game.roundScores)[id] ?? 0)}
                </span>
              </ChallengePortrait>
            )
            return (
              <li key={id}>
                {game.phase === 'handoff' && playing && id !== human ? (
                  <button
                    type="button"
                    aria-pressed={selected === id}
                    onClick={() => setSelected(id)}
                  >
                    {portrait}
                  </button>
                ) : (
                  portrait
                )}
              </li>
            )
          })}
        </ul>
        <div className="abyss-actions abyss-actions--footer">
          {game.phase === 'verdict' && (
            <button
              type="button"
              onClick={() => {
                setSelected(undefined)
                setGame(advanceVerdict(game))
              }}
            >
              {game.out ? t('Continue') : t('Start playoff')}
            </button>
          )}
          {game.phase === 'playoff' && !humanPlayoff && (
            <button type="button" onClick={() => setGame(spinPlayoff(game))}>
              {t('Reveal playoff spins')}
            </button>
          )}
          {game.phase === 'handoff' && (
            <button
              type="button"
              disabled={playing && !selected}
              onClick={() => {
                setGame(settleHandoffs(game, preference, selected))
                sound('link')
              }}
            >
              {playing ? t('Seal handoff') : t('Reveal handoffs')}
            </button>
          )}
          {!result && (!playing || game.out === human) && (
            <button
              type="button"
              data-skip-button
              onClick={() => setGame(simulateAbyss(game, preference))}
            >
              {t('Skip to results')}
            </button>
          )}
          {result && (
            <button
              type="button"
              onClick={() => props.onFinish?.(result.rawValue, undefined, result.completion)}
            >
              {t('Continue')}
            </button>
          )}
        </div>
      </div>
    </ChallengeStage>
  )
}
