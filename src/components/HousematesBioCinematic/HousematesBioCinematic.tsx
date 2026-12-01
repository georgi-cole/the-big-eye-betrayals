import type { CSSProperties } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { SoundManager } from '../../services/sound/SoundManager'
import { preloadImages } from '../../utils/preloadImages'
import {
  createCinematicAudio,
  type CinematicAudioController,
} from '../../services/sound/cinematicAudio'
import {
  BETRAYALS_BIO_CARDS,
  HOUSEMATES_BIO_CARDS,
  type HousematesBioCard,
} from './housematesBioData'
import { BULGARIAN_BIOGRAPHIES } from './bulgarianBiographies'
import { useBetrayalsLanguage } from '../../betrayals/localization/useBetrayalsLanguage'
import GameBackButton from '../ui/GameBackButton/GameBackButton'
import './HousematesBioCinematic.css'
import './HousematesBioCinematic.betrayals.css'

const BASE = import.meta.env.BASE_URL.replace(/\/$/, '')
const INTRO_DURATION_MS = 3_200

interface IntroHubAudioWindow extends Window {
  _introhubMusicOn?: boolean
}

type HousematesView = 'intro' | 'map' | 'profile'

function asset(path: string): string {
  return `${BASE}${path}`
}

function portraitSrc(card: HousematesBioCard): string {
  return asset(`/assets/Informal_attires/${card.portraitFile}`)
}

function backdropSrc(card: HousematesBioCard): string {
  return asset(`/assets/housemate-bio-backgrounds/${card.backdrop}.webp`)
}

const HOUSEMATE_BACKDROP_PRELOADS = Array.from(new Set(HOUSEMATES_BIO_CARDS.map(backdropSrc)))
const INITIAL_HOUSEMATE_BACKDROPS = Array.from(
  new Set(HOUSEMATES_BIO_CARDS.slice(0, 2).map(backdropSrc))
)
const REMAINING_HOUSEMATE_BACKDROPS = HOUSEMATE_BACKDROP_PRELOADS.filter(
  (source) => !INITIAL_HOUSEMATE_BACKDROPS.includes(source)
)
const CASTLE_BACKDROPS = ['observatory.jpg', 'portrait-wall.webp', 'council.jpg'].map((file) =>
  asset('/assets/betrayals/' + file)
)

const BULGARIAN_CARDS = BETRAYALS_BIO_CARDS.map((card) => ({
  ...card,
  ...BULGARIAN_BIOGRAPHIES[card.id],
}))

function Intro({
  castle,
  bulgarian,
  onExplore,
}: {
  castle: boolean
  bulgarian: boolean
  onExplore: () => void
}) {
  return (
    <motion.section
      className="hbc-intro"
      initial={{ opacity: 0, scale: 1.03 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.985 }}
      transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="hbc-intro__grain" aria-hidden="true" />
      <div className="hbc-intro__copy">
        <motion.p
          className="hbc-kicker"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
        >
          {bulgarian
            ? 'The Big Eye: Предателства'
            : castle
              ? 'The Big Eye: Betrayals'
              : 'The Big Eye presents'}
        </motion.p>
        <motion.h1
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.32, duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        >
          {bulgarian ? (
            'Запознай се с играчите'
          ) : (
            <>
              Meet the
              <br />
              Players
            </>
          )}
        </motion.h1>
        <motion.p
          className="hbc-intro__sub"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.7 }}
        >
          {bulgarian
            ? 'Влез в портретната галерия, за да се запознаеш с гостите на замъка.'
            : castle
              ? 'Open the portrait gallery to meet the castle guests.'
              : '22 lives. One hub. Follow the stories you want to know.'}
        </motion.p>
        <motion.button
          className="hbc-primary-action"
          type="button"
          onClick={onExplore}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1.02 }}
        >
          {bulgarian ? 'Влез в галерията' : castle ? 'Enter the gallery' : 'Enter the hub'}{' '}
          <span aria-hidden="true">→</span>
        </motion.button>
      </div>
    </motion.section>
  )
}

function HousemateCarousel({
  castle,
  bulgarian,
  cards,
  onSelect,
}: {
  castle: boolean
  bulgarian: boolean
  cards: readonly HousematesBioCard[]
  onSelect: (index: number) => void
}) {
  const [activeIndex, setActiveIndex] = useState(0)
  const activeCard = cards[activeIndex]

  const move = (direction: -1 | 1) => {
    setActiveIndex((current) => (current + direction + cards.length) % cards.length)
  }

  return (
    <motion.section
      className="hbc-carousel"
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -16 }}
      transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="hbc-carousel__aurora" aria-hidden="true" />
      <header className="hbc-carousel__heading">
        {!castle && <p className="hbc-kicker">Meet the players</p>}
        <h1>
          {bulgarian
            ? 'Портретна галерия'
            : castle
              ? 'The Portrait Gallery'
              : 'One story at a time.'}
        </h1>
        <p>
          {bulgarian
            ? 'Разгледай гостите и докосни портрет, за да прочетеш историята им.'
            : 'Browse the cast, then tap a card to open their full story.'}
        </p>
      </header>

      <div
        className="hbc-carousel__viewport"
        aria-label={bulgarian ? 'Портрети на играчите' : 'Player carousel'}
      >
        <motion.div
          className="hbc-carousel__track"
          animate={{ x: `-${activeIndex * 80}vw` }}
          transition={{ type: 'spring', stiffness: 260, damping: 30, mass: 0.72 }}
          drag="x"
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0.14}
          onDragEnd={(_, info) => {
            if (info.offset.x <= -42) move(1)
            if (info.offset.x >= 42) move(-1)
          }}
        >
          {cards.map((card, index) => {
            const isActive = index === activeIndex
            return (
              <button
                key={card.id}
                className="hbc-carousel__card"
                type="button"
                onClick={() => (isActive ? onSelect(index) : setActiveIndex(index))}
                data-active={isActive ? 'true' : 'false'}
                aria-current={isActive ? 'true' : undefined}
                aria-label={
                  bulgarian
                    ? isActive
                      ? `Прочети историята на ${card.name}`
                      : `Покажи ${card.name}`
                    : isActive
                      ? `Open ${card.name}'s full story`
                      : `Show ${card.name}`
                }
                style={
                  {
                    '--hbc-accent': `var(--hbc-theme-accent, ${card.accent})`,
                    '--hbc-carousel-backdrop': `url("${backdropSrc(card)}")`,
                  } as CSSProperties
                }
              >
                <div className="hbc-carousel__card-background" aria-hidden="true" />
                <span className="hbc-carousel__card-number">
                  {String(index + 1).padStart(2, '0')} / {cards.length}
                </span>
                <img src={portraitSrc(card)} alt="" aria-hidden="true" draggable={false} />
                <span className="hbc-carousel__card-copy">
                  <strong>{card.name}</strong>
                  <small>
                    {card.age} · {card.profession}
                  </small>
                  <em>
                    {bulgarian
                      ? isActive
                        ? 'Прочети историята →'
                        : 'Докосни за преглед'
                      : isActive
                        ? 'Read full story →'
                        : 'Tap to preview'}
                  </em>
                </span>
              </button>
            )
          })}
        </motion.div>
      </div>

      <div className="hbc-carousel__controls">
        <button
          type="button"
          onClick={() => move(-1)}
          aria-label={bulgarian ? 'Предишен играч' : 'Previous player'}
        >
          <span aria-hidden="true">←</span>
        </button>
        <div className="hbc-carousel__current" aria-live="polite">
          <strong>{activeCard.name}</strong>
          <span>
            {String(activeIndex + 1).padStart(2, '0')} / {String(cards.length).padStart(2, '0')}
          </span>
        </div>
        <button
          type="button"
          onClick={() => move(1)}
          aria-label={bulgarian ? 'Следващ играч' : 'Next player'}
        >
          <span aria-hidden="true">→</span>
        </button>
      </div>
    </motion.section>
  )
}

function HousemateProfile({
  card,
  index,
  count,
  castle,
  bulgarian,
  onBack,
  onPrevious,
  onNext,
}: {
  card: HousematesBioCard
  index: number
  count: number
  castle: boolean
  bulgarian: boolean
  onBack: () => void
  onPrevious: () => void
  onNext: () => void
}) {
  const hasPrevious = index > 0
  const hasNext = index < count - 1

  return (
    <motion.section
      className="hbc-profile"
      style={
        {
          '--hbc-accent': `var(--hbc-theme-accent, ${card.accent})`,
          '--hbc-profile-backdrop': `url("${backdropSrc(card)}")`,
        } as CSSProperties
      }
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <div className="hbc-profile__backdrop" aria-hidden="true" />
      <div className="hbc-profile__grade" aria-hidden="true" />
      {castle ? (
        <GameBackButton
          className="hbc-back-button"
          label={bulgarian ? 'Назад към портретната галерия' : 'Back to the portrait gallery'}
          onClick={onBack}
        />
      ) : (
        <button className="hbc-back-button" type="button" onClick={onBack}>
          <span aria-hidden="true">←</span> All players
        </button>
      )}

      <div className="hbc-profile__layout">
        <motion.div
          className="hbc-profile__portrait-stage"
          initial={{ opacity: 0, x: -28, y: 18 }}
          animate={{ opacity: 1, x: 0, y: 0 }}
          transition={{ duration: 0.56, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="hbc-profile__halo" aria-hidden="true" />
          <img
            className="hbc-profile__portrait"
            src={portraitSrc(card)}
            alt={card.fullName}
            draggable={false}
          />
        </motion.div>

        <motion.article
          className="hbc-profile__copy"
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.56, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
        >
          <p className="hbc-profile__counter">
            {bulgarian ? 'Гост' : castle ? 'Guest' : 'Hubmate'} {String(index + 1).padStart(2, '0')}{' '}
            <span>/</span> {count}
          </p>
          <h1>{card.name}</h1>
          <p className="hbc-profile__facts">
            {card.age} · {card.location} · {card.profession}
          </p>
          <div className="hbc-profile__story">
            <span>{bulgarian ? 'История' : castle ? 'Their story' : 'In the Hub'}</span>
            <p>{card.introduction}</p>
          </div>
          <div className="hbc-profile__why">
            <span>{bulgarian ? 'За какво играе' : 'Their why'}</span>
            <p>{card.prizePlan}</p>
          </div>
        </motion.article>
      </div>

      <nav
        className="hbc-profile__nav"
        aria-label={bulgarian ? 'Разгледай още играчи' : 'Hubmate navigation'}
      >
        <button type="button" onClick={onPrevious} disabled={!hasPrevious}>
          {bulgarian ? 'Предишен' : 'Previous'}
        </button>
        <button type="button" onClick={onNext} disabled={!hasNext}>
          {bulgarian ? 'Следващ' : 'Next'} <span aria-hidden="true">→</span>
        </button>
      </nav>
    </motion.section>
  )
}

export interface HousematesBioCinematicProps {
  onComplete: () => void
  variant?: 'betrayals'
}

export default function HousematesBioCinematic({
  onComplete,
  variant,
}: HousematesBioCinematicProps) {
  const castle = variant === 'betrayals'
  const { language } = useBetrayalsLanguage()
  const bulgarian = castle && language === 'bg'
  const cards = bulgarian ? BULGARIAN_CARDS : castle ? BETRAYALS_BIO_CARDS : HOUSEMATES_BIO_CARDS
  const reducedMotion = useReducedMotion() ?? false
  const [view, setView] = useState<HousematesView>('intro')
  const [selectedIndex, setSelectedIndex] = useState(0)
  const onCompleteRef = useRef(onComplete)
  const audioRef = useRef<CinematicAudioController | null>(null)
  const completeRef = useRef(false)

  const selectedCard = cards[selectedIndex]

  useEffect(() => {
    const warmHousemateBackdrops = () => {
      if (castle) {
        preloadImages(CASTLE_BACKDROPS)
        return
      }
      preloadImages(INITIAL_HOUSEMATE_BACKDROPS)
      preloadImages(REMAINING_HOUSEMATE_BACKDROPS, 'low')
    }
    warmHousemateBackdrops()
    document.addEventListener('visibilitychange', warmHousemateBackdrops)
    return () => document.removeEventListener('visibilitychange', warmHousemateBackdrops)
  }, [castle])

  useEffect(() => {
    onCompleteRef.current = onComplete
  }, [onComplete])

  const finish = useCallback(() => {
    if (completeRef.current) return
    completeRef.current = true
    audioRef.current?.fadeOutAndStop(420)
    onCompleteRef.current()
  }, [])

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    if (!castle) {
      SoundManager.panicStopAllMusic()
      const audio = createCinematicAudio(
        asset('/assets/sounds/cinematic/HousematesBio.mp4'),
        0.78,
        {
          loop: true,
        }
      )
      audioRef.current = audio
      if ((window as IntroHubAudioWindow)._introhubMusicOn !== false) audio.play()
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') finish()
    }
    window.addEventListener('keydown', onKeyDown)

    return () => {
      window.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
      audioRef.current?.dispose()
      audioRef.current = null
      if (!castle) void SoundManager.syncMusic()
    }
  }, [castle, finish])

  useEffect(() => {
    if (view !== 'intro') return undefined
    const timeout = window.setTimeout(() => setView('map'), reducedMotion ? 0 : INTRO_DURATION_MS)
    return () => window.clearTimeout(timeout)
  }, [reducedMotion, view])

  const openProfile = useCallback((index: number) => {
    setSelectedIndex(index)
    setView('profile')
  }, [])

  const changeProfile = useCallback(
    (direction: -1 | 1) => {
      setSelectedIndex((current) => Math.min(cards.length - 1, Math.max(0, current + direction)))
    },
    [cards.length]
  )

  return (
    <div
      className={`hbc${reducedMotion ? ' hbc--reduced-motion' : ''}`}
      data-edition={variant}
      role="dialog"
      aria-modal="true"
      aria-label={bulgarian ? 'Играчи' : castle ? 'Players' : 'Meet the Hubmates'}
    >
      <button
        className="hbc__exit"
        type="button"
        onClick={finish}
        aria-label={bulgarian ? 'Затвори галерията' : castle ? 'Close Players' : 'Exit Hubmates'}
      >
        {!castle && 'Exit '}
        <span aria-hidden="true">×</span>
      </button>
      {!castle && (
        <div className="hbc__sound" aria-label="Hubmates music is playing">
          ♫
        </div>
      )}

      <main className="hbc__stage" aria-live="polite">
        <AnimatePresence mode="wait" initial={false}>
          {view === 'intro' && (
            <Intro
              key="intro"
              castle={castle}
              bulgarian={bulgarian}
              onExplore={() => setView('map')}
            />
          )}
          {view === 'map' && (
            <HousemateCarousel
              key="carousel"
              castle={castle}
              bulgarian={bulgarian}
              cards={cards}
              onSelect={openProfile}
            />
          )}
          {view === 'profile' && selectedCard && (
            <HousemateProfile
              key={selectedCard.id}
              card={selectedCard}
              index={selectedIndex}
              count={cards.length}
              castle={castle}
              bulgarian={bulgarian}
              onBack={() => setView('map')}
              onPrevious={() => changeProfile(-1)}
              onNext={() => changeProfile(1)}
            />
          )}
        </AnimatePresence>
      </main>
    </div>
  )
}
