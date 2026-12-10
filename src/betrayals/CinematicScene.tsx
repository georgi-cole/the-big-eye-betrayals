import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState } from 'react'
import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'
import type { CSSProperties } from 'react'
import { appearanceFromAssetUrl } from '../appearance/catalog'
import { ANTIQUE_PORTRAIT_FRAME_URL } from '../appearance/portraitFraming'
import FullSizeCutoutImage from '../components/FullSizeCutoutImage/FullSizeCutoutImage'
import BetrayalsCinematicSkipButton from './BetrayalsCinematicSkipButton'
import walkManifest from '../cinematic/ceremonies/walk-manifest.json'
import { usePresentationReducedMotion } from '../services/presentation/usePresentationReducedMotion'
import { preloadImage } from '../utils/preload'
import { cinematicLookId, seatedCutout } from './cinematicCast'
import { RoundTableShot } from './RoundTableShot'
import { SleepMask } from './SleepMask'
import { BanishmentExitFilm } from './BanishmentExitFilm'
import type { Run } from './run'
import { BetrayalsFinale, finaleBackdrop } from './BetrayalsFinale'
import { betrayalsRoleRevealCue } from './betrayalsSoundtrack'
import { betrayalRevealCut, betrayalRevealCuts } from './betrayalRevealDirection'
import {
  BanishmentIdent,
  banishmentCoin,
  banishmentIdentDuration,
  waxEnvelope,
} from './BanishmentIdent'
import { sadBetrayalsPortrait } from './betrayalsAppearance'
import type { CastleNightShot, CastleWeather } from './presentation'
import { HotelBedroom } from './HotelBedroom'
import { WeatherAtmosphere } from './WeatherAtmosphere'
import {
  hotelBedroomPath,
  hotelBedroomWeather,
  hotelCurtainPath,
  hotelCurtainSides,
  type NightRoom,
} from './hotelBedroomArt'
import { ConclaveFilm } from './ConclaveFilm'
import { RecruitmentReplyShot, RecruitmentVisitor } from './RecruitmentCinematic'
import { recruitmentDeclineLabel, type RecruitmentKind } from './recruitment'
import { CastleNightfall } from './CastleNightfall'
import { nightfallArt } from './castleNightfallArt'
import {
  conclaveCueVolume,
  conclaveOpeningBeats,
  conclaveRevealed,
  conclaveTableHold,
} from './conclaveDirection'
import './CinematicScene.css'
import './ceremonyActions.css'

export type CinematicCastMember = {
  id: string
  name: string
  portrait?: string
  concealed?: boolean
  conclaveSeat?: number
  human?: boolean
  exit?: { day: number }
}

type SceneKind =
  | 'conclave-arrival'
  | 'conclave-shadow'
  | 'conclave-seal'
  | 'nightfall'
  | 'castle-wakes'
  | 'awakening'
  | 'shield'
  | 'shared-chain-results'
  | 'death-letter'
  | 'great-hall-verdict'
  | 'recruitment-offer'
  | 'recruitment-answer'
  | 'round-table'
  | 'departure'
  | 'elimination'
  | 'sunset'
  | 'interlude'
  | 'final-five'
  | 'finale'

export type CinematicSceneData = {
  id: string
  kind: SceneKind
  nightWeather?: CastleWeather
  castleNightShot?: CastleNightShot
  title?: string
  openingTitle?: string
  subtitle?: string
  cast?: readonly CinematicCastMember[]
  subject?: CinematicCastMember
  darkSeatId?: string
  role?: string
  weather?: CastleWeather
  nightRoom?: NightRoom
  concealed?: boolean
  backdrop?: string
  repeat?: boolean
  conclaveOpening?: boolean
  teamBank?: number
  winnerPayouts?: Readonly<Record<string, number>>
  winners?: readonly CinematicCastMember[]
  revealedBetrayers?: readonly Pick<CinematicCastMember, 'id' | 'name'>[]
  verdict?: 'loyal' | 'betrayer'
  finaleResult?: Run['result']
  loyalSweep?: boolean
  recruitment?: {
    kind: RecruitmentKind
    recruiter?: CinematicCastMember
    accepted?: boolean
    showDelivery?: boolean
    continueTonight?: boolean
  }
}

export type CinematicCompletion = 'played' | 'skipped'

type SceneBeat = {
  title: string
  hold?: number
  cue?: string
}

const assetBase = import.meta.env.BASE_URL + 'assets/'
const sceneArt = assetBase + 'betrayals/'
const chamber = sceneArt + 'observatory.jpg'
const council = sceneArt + 'council.jpg'
const corridor = sceneArt + 'night.jpg'
const shield = assetBase + 'ceremonies/shared/safety-shield-reveal.webp'
const defaultRevealLook = assetBase + 'player_characters/character 5/main.webp'
const murderedStamp = sceneArt + 'verdict-murdered.png'
const wings = sceneArt + 'loyal-wings.webp'
const halo = assetBase + 'ceremonies/vfx/champagne-halo-v1.webp'
const thornHalo = sceneArt + 'betrayer-thorn-halo.webp'
const betrayerHood = sceneArt + 'conclave/hood-front.webp'
const curtain = sceneArt + 'closed-stage-curtain.jpg'
const betrayerRevealHold = 4850
const hotelArt = sceneArt + 'hotel-night/'
const hotelChair = sceneArt + 'hotel-chair.webp'
const hotelOpening = [['arrival', 'hotel-knock'], undefined, ['executor', 'hotel-door']] as const
const handoffDuration = 1100
const castleTransitionHold = 750
const castleTransitionFade = 650
const hotelArrivalBeats = [
  { title: 'The guest wing', hold: 2200 },
  { title: 'Asleep inside', hold: 2450 },
  { title: 'A knock at the door', hold: 2650, cue: 'door' },
] as const
const ultimatumBeats: readonly SceneBeat[] = [
  ...hotelArrivalBeats,
  { title: 'The visitor', hold: 1700, cue: 'conclave_cloth' },
  { title: 'The ultimatum' },
]
const ultimatumReply: readonly SceneBeat[] = [
  { title: 'The ultimatum', hold: 1600, cue: 'conclave_cloth' },
  { title: 'The answer', hold: 2300 },
  { title: 'The night goes on' },
]

const direction: Record<SceneKind, { backdrop: string; beats: readonly SceneBeat[] }> = {
  'conclave-arrival': {
    backdrop: chamber,
    beats: [{ title: 'Behind closed doors', hold: 1800, cue: 'door' }, { title: 'The Conclave' }],
  },
  'conclave-shadow': {
    backdrop: sceneArt + 'conclave/chamber.webp',
    beats: [{ title: 'Behind closed doors', hold: 3100 }, { title: 'The Conclave' }],
  },
  'conclave-seal': {
    backdrop: chamber,
    beats: [
      { title: 'The decision is made', hold: 1650 },
      { title: 'Sealed in wax', hold: 1450, cue: 'conclave_seal' },
      { title: 'The Conclave adjourns' },
    ],
  },
  nightfall: {
    backdrop: nightfallArt,
    beats: [{ title: 'Night falls', hold: 3600 }, { title: 'Lights out' }],
  },
  'castle-wakes': {
    backdrop: nightfallArt,
    beats: [{ title: 'The castle wakes', hold: 3370 }, { title: 'Dawn' }],
  },
  awakening: {
    backdrop: chamber,
    beats: [
      { title: 'The castle stirs', hold: 450 },
      { title: 'One by one', hold: 1150 },
      { title: 'Morning roll call', cue: 'reveal' },
    ],
  },
  shield: {
    backdrop: chamber,
    beats: [
      { title: 'The challenge is over', hold: 860 },
      { title: 'Full Immunity', cue: 'shield' },
    ],
  },
  'shared-chain-results': {
    backdrop: chamber,
    beats: [{ title: 'The team bank is sealed.' }],
  },
  'death-letter': {
    backdrop: corridor,
    beats: [
      ...hotelArrivalBeats,
      { title: 'A sealed letter', hold: 3600 },
      { title: 'The Conclave’s letter', hold: 5000 },
      { title: 'Murdered at night', cue: 'impact' },
    ],
  },
  'great-hall-verdict': {
    backdrop: chamber,
    beats: [{ title: 'Murdered in the Great Hall', cue: 'impact' }],
  },
  'recruitment-offer': {
    backdrop: corridor,
    beats: [
      ...hotelArrivalBeats,
      { title: 'A sealed letter', hold: 2350 },
      { title: 'An invitation from the Conclave' },
    ],
  },
  'recruitment-answer': {
    backdrop: corridor,
    beats: [{ title: 'Your answer', hold: 1750 }, { title: 'The night goes on' }],
  },
  'round-table': {
    backdrop: council,
    beats: [{ title: 'The Round Table', hold: 1150 }, { title: 'The Round Table' }],
  },
  departure: {
    backdrop: chamber,
    beats: [
      { title: 'Banished', hold: 2100 },
      { title: 'Banished', hold: 3100 },
      { title: 'Leaves the castle' },
      { title: 'Banished' },
    ],
  },
  elimination: {
    backdrop: corridor,
    beats: [
      { title: 'One seat stays dark', hold: 1550 },
      { title: 'Murdered at night', cue: 'impact' },
    ],
  },
  sunset: {
    backdrop: chamber,
    beats: [{ title: 'The last of the light', hold: 2200 }, { title: 'The castle sleeps' }],
  },
  finale: {
    backdrop: finaleBackdrop,
    beats: [{ title: 'The last decision', hold: 900 }, { title: 'Season result' }],
  },
  'final-five': {
    backdrop: chamber,
    beats: [{ title: 'Five guests remain', hold: 1450 }, { title: 'The Final Five' }],
  },
  interlude: {
    backdrop: chamber,
    beats: [{ title: 'Inside the castle', hold: 1200 }, { title: 'Meanwhile…' }],
  },
}

const walkAssets: Readonly<Record<string, { src: string; frames: number; frameMs: number }>> =
  walkManifest.characters

function ceremonyCharacter(subject: CinematicCastMember) {
  if (!subject.human) return subject.id
  const look = appearanceFromAssetUrl(subject.portrait)
  return look?.kind === 'catalog' ? 'character-' + Number(look.lookId.slice(3)) : 'character-5'
}

function Portrait({ member, mourning }: { member: CinematicCastMember; mourning?: boolean }) {
  const sad = mourning ? sadBetrayalsPortrait(member.portrait) : undefined
  return member.portrait ? (
    <img
      src={sad || member.portrait}
      onError={(event) => {
        if (sad && member.portrait && event.currentTarget.getAttribute('src') === sad) {
          event.currentTarget.src = member.portrait
        }
      }}
      alt=""
      decoding="async"
      draggable={false}
    />
  ) : (
    <span aria-hidden="true">{member.name[0]}</span>
  )
}

function WaxLetter({ sealed }: { sealed: boolean }) {
  return (
    <div className="betrayals-cine__letter" data-sealed={sealed} aria-hidden="true">
      <div className="betrayals-cine__envelope" />
      <div className="betrayals-cine__wax">
        <i />
      </div>
      <div className="betrayals-cine__stamp" />
    </div>
  )
}

function RollCall({
  cast = [],
  darkSeatId,
  beat,
  sleeping = false,
}: {
  cast?: CinematicSceneData['cast']
  darkSeatId?: string
  beat: number
  sleeping?: boolean
}) {
  const { t } = useBetrayalsLanguage()
  return (
    <ul
      className="betrayals-cine__rollcall"
      aria-label={t(sleeping ? 'The sleeping castle' : 'Morning roll call')}
      data-sleeping={sleeping}
    >
      {cast.map((member, index) => {
        const dark = member.id === darkSeatId
        const empty = Boolean(member.exit) && !dark
        return (
          <li
            className="betrayals-cine__tile"
            key={member.id}
            aria-label={beat > 1 && dark ? t('{name}, absent', { name: member.name }) : undefined}
            data-awake={!sleeping && beat > 0 && !dark && !empty}
            data-empty={empty || undefined}
            style={{ '--wake-order': Math.floor(index / 5) } as CSSProperties}
          >
            <Portrait member={member} mourning={!!darkSeatId && beat > 1 && !dark && !empty} />
            {!empty && (beat < 2 || !dark) && <SleepMask portrait={member.portrait} />}
            {beat > 1 && dark && <span className="betrayals-cine__dark-mark" aria-hidden="true" />}
            <span className="betrayals-cine__tile-name">{member.name}</span>
          </li>
        )
      })}
    </ul>
  )
}

function GroundedReveal({
  subject,
  role,
  falseLoyal,
  hoodCut,
  betrayalTurn,
}: {
  subject: CinematicCastMember
  role?: string
  falseLoyal?: boolean
  hoodCut?: boolean
  betrayalTurn?: boolean
}) {
  const unidentified = subject.human && !subject.portrait
  const [frontFailed, setFrontFailed] = useState(false)
  const customPortrait =
    subject.human &&
    subject.portrait &&
    appearanceFromAssetUrl(subject.portrait)?.kind !== 'catalog'
  const character = ceremonyCharacter(subject)
  const matchingPose = !frontFailed && !customPortrait && walkAssets[character]
  return (
    <div className="betrayals-cine__reveal-plane" aria-hidden="true">
      <div className="betrayals-cine__reveal-light" />
      {(role === 'Loyal' || falseLoyal) && (
        <div className="betrayals-cine__loyal-light">
          <img src={wings} className="betrayals-cine__loyal-wings" alt="" />
          <img src={halo} className="betrayals-cine__loyal-halo" alt="" />
        </div>
      )}
      {falseLoyal && (
        <div className="betrayals-cine__corruption">
          <div className="betrayals-cine__corruption-spread">
            <img src={wings} className="betrayals-cine__loyal-wings" alt="" />
          </div>
          <img src={thornHalo} className="betrayals-cine__thorn-halo" alt="" />
        </div>
      )}
      {(role === 'Betrayer' || betrayalTurn) && <div className="betrayals-cine__embers" />}
      <div className="betrayals-cine__reveal-actor" data-unidentified={unidentified || undefined}>
        {matchingPose ? (
          <img
            className="betrayals-cine__reveal-front"
            src={assetBase + 'ceremonies/characters/' + character + '/ceremony-front.webp'}
            onError={() => setFrontFailed(true)}
            alt=""
            draggable={false}
          />
        ) : (
          <FullSizeCutoutImage
            player={{
              id: subject.id,
              name: subject.name,
              avatar: unidentified ? defaultRevealLook : subject.portrait,
              isUser: subject.human,
            }}
            attire="formal"
            grounded
            alt=""
            draggable={false}
          />
        )}
        {hoodCut && <img className="betrayals-cine__betrayer-hood" src={betrayerHood} alt="" />}
      </div>
    </div>
  )
}

function hotelShot(
  beat: number,
  lookId?: string,
  nightRoom?: NightRoom,
  hasSubject = false,
  offer?: RecruitmentKind
) {
  if (beat === 1)
    return {
      src: import.meta.env.BASE_URL + hotelBedroomPath(nightRoom),
      fallback: import.meta.env.BASE_URL + hotelBedroomPath(),
    }
  if (offer === 'ultimatum' && beat === 2)
    return { src: sceneArt + 'hotel-door.webp', fallback: corridor }
  if (offer === 'invitation' && beat === 4)
    return { src: hotelArt + 'letter.webp', fallback: corridor }
  const opening = hotelOpening[beat]
  if (opening)
    return { src: hotelArt + opening[0] + '.webp', fallback: sceneArt + opening[1] + '.webp' }
  const room = beat === 3 && hasSubject ? hotelChair : hotelArt + 'letter.webp'
  if (lookId && (beat === 3 || beat === 4)) {
    return { src: hotelArt + lookId + (beat === 3 ? '-sealed.webp' : '-open.webp'), fallback: room }
  }
  return { src: room, fallback: corridor }
}

function HotelCamera({
  beat,
  lookId,
  nightRoom,
  portrait,
  weather,
  offer,
  invitationAnswer,
  reducedMotion,
}: {
  beat: number
  lookId?: string
  nightRoom?: NightRoom
  portrait?: string
  weather?: CastleWeather
  offer?: RecruitmentKind
  invitationAnswer?: boolean
  reducedMotion: boolean
}) {
  const { t } = useBetrayalsLanguage()
  const hasSubject = Boolean(lookId || portrait)
  const shot = hotelShot(beat, lookId, nightRoom, hasSubject, offer)
  const [current, setCurrent] = useState(shot.src)
  const [cutoutFailed, setCutoutFailed] = useState(false)
  const composeGuest = beat === 3 && hasSubject && current === hotelChair
  const cutout = composeGuest && lookId && !cutoutFailed ? seatedCutout(lookId) : undefined
  const reader = composeGuest && (cutout?.src ?? portrait)
  const sleepingRoom = beat === 1 && current !== corridor
  function recoverBackdrop() {
    if (current !== corridor) setCurrent(current === shot.src ? shot.fallback : corridor)
  }
  return (
    <div
      className="betrayals-hotel__camera"
      data-shot={beat}
      data-letter-portrait={
        Boolean(lookId && (beat === 3 || (beat === 4 && !offer)) && current === shot.src) ||
        undefined
      }
      data-composite={composeGuest || undefined}
      aria-hidden="true"
    >
      {sleepingRoom ? (
        <HotelBedroom
          src={current}
          nightRoom={current === shot.src ? nightRoom : undefined}
          weather={weather}
          reducedMotion={reducedMotion}
          onError={recoverBackdrop}
        />
      ) : (
        <img className="betrayals-cine__backdrop" src={current} alt="" onError={recoverBackdrop} />
      )}
      {offer === 'invitation' && beat === 4 && current === shot.src && (
        <div className="recruitment-letter__message">
          {invitationAnswer === undefined ? (
            <>
              <span>{t('Will you join us?')}</span>
              <span>{t('The Conclave')}</span>
            </>
          ) : (
            <span>{t(invitationAnswer ? 'I will join you.' : 'I will stay Loyal.')}</span>
          )}
        </div>
      )}
      {reader && (
        <div
          className="betrayals-hotel__reader"
          data-crop={cutout?.crop ? 'bust' : undefined}
          data-portrait={!cutout || undefined}
        >
          <img
            src={reader}
            alt=""
            draggable={false}
            style={cutout?.crop}
            onError={cutout ? () => setCutoutFailed(true) : undefined}
          />
        </div>
      )}
    </div>
  )
}

export function CinematicPortraitVerdict({
  subject,
  stamp,
  showName = true,
}: {
  subject: CinematicCastMember
  stamp?: 'murdered' | 'banished'
  showName?: boolean
}) {
  const { language, t } = useBetrayalsLanguage()
  return (
    <div className="betrayals-cine__verdict" data-stamp={stamp}>
      <div className="betrayals-cine__verdict-photo" aria-hidden="true">
        <Portrait member={subject} />
      </div>
      {stamp === 'banished' && (
        <img
          className="betrayals-cine__verdict-frame"
          src={ANTIQUE_PORTRAIT_FRAME_URL}
          alt=""
          draggable={false}
        />
      )}
      {showName && (
        <div className="betrayals-cine__verdict-copy">
          <strong>{subject.name}</strong>
        </div>
      )}
      {stamp === 'banished' && (
        <span className="betrayals-cine__verdict-stamp betrayals-cine__verdict-stamp--text">
          {t('Banished')}
        </span>
      )}
      {stamp === 'murdered' &&
        (language === 'bg' ? (
          <span className="betrayals-cine__verdict-stamp betrayals-cine__verdict-stamp--text">
            Убийство
          </span>
        ) : (
          <img
            className="betrayals-cine__verdict-stamp"
            src={murderedStamp}
            alt={t('Murdered')}
            draggable={false}
          />
        ))}
    </div>
  )
}

function Stage({
  scene,
  beat,
  reducedMotion,
  revealRole,
  falseLoyal,
  hoodCut,
  betrayalTurn,
}: {
  scene: CinematicSceneData
  beat: number
  reducedMotion: boolean
  revealRole?: string
  falseLoyal?: boolean
  hoodCut?: boolean
  betrayalTurn?: boolean
}) {
  const { kind, cast, concealed } = scene
  const subject = concealed || scene.subject?.concealed ? undefined : scene.subject

  switch (kind) {
    case 'conclave-arrival':
      return null
    case 'conclave-seal':
      return cast?.length ? null : <WaxLetter sealed={beat > 0} />
    case 'sunset':
      if (cast?.length && beat > 0) return <RollCall cast={cast} beat={beat} sleeping />
      if (scene.weather && scene.weather !== 'clear') return null
      return (
        <div className="betrayals-cine__horizon" aria-hidden="true">
          <i />
        </div>
      )
    case 'final-five':
      return beat > 0 && <RollCall cast={cast} beat={1} />
    case 'awakening':
      return <RollCall cast={cast} darkSeatId={scene.darkSeatId ?? subject?.id} beat={beat} />
    case 'shield':
      return (
        <div className="betrayals-cine__shield" data-shown={beat > 0}>
          <div className="betrayals-cine__shield-light" aria-hidden="true" />
          <img src={shield} alt="" decoding="async" draggable={false} />
          {subject && beat > 0 && <strong>{subject.name}</strong>}
        </div>
      )
    case 'death-letter':
      return (
        beat === 5 && subject && <CinematicPortraitVerdict subject={subject} stamp="murdered" />
      )
    case 'great-hall-verdict':
      return subject && <CinematicPortraitVerdict subject={subject} stamp="murdered" />
    case 'round-table':
      return (
        <RoundTableShot
          cast={cast ?? []}
          angle={beat === 0 ? 'left' : 'right'}
          close={beat > 0}
          reducedMotion={reducedMotion}
        />
      )
    case 'departure':
      return beat < 2 && subject ? (
        <GroundedReveal
          subject={subject}
          role={reducedMotion ? undefined : revealRole}
          falseLoyal={falseLoyal}
          hoodCut={hoodCut}
          betrayalTurn={betrayalTurn}
        />
      ) : null
    case 'elimination':
      return (
        subject && (
          <CinematicPortraitVerdict subject={subject} stamp={beat > 0 ? 'murdered' : undefined} />
        )
      )
    case 'finale':
    case 'recruitment-offer':
    case 'recruitment-answer':
    case 'interlude':
    case 'shared-chain-results':
      return null
  }
}

export function CinematicScene({
  scene,
  onComplete,
  reducedMotion = false,
  playEffect,
  autoAdvance = false,
  fadeToGame = true,
  getRosterSeat,
  onFinaleReveal,
  onRecruitmentAnswer,
  onDepartureWalkChange,
  onDepartureBetrayalChange,
}: {
  scene: CinematicSceneData
  onComplete: (completion: CinematicCompletion) => void
  reducedMotion?: boolean
  playEffect?: (key: string, volume?: number) => void
  autoAdvance?: boolean
  fadeToGame?: boolean
  getRosterSeat?: (id: string) => HTMLElement | null
  onFinaleReveal?: (id: string) => void
  onRecruitmentAnswer?: (accept: boolean) => void
  onDepartureWalkChange?: (id: string | undefined) => void
  onDepartureBetrayalChange?: (id: string | undefined) => void
}) {
  const { t, language } = useBetrayalsLanguage()
  const dialog = useRef<HTMLDialogElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const lastCue = useRef('')
  const finished = useRef(false)
  const departureWalkStarted = useRef(false)
  const titleId = useId()
  const [position, setPosition] = useState({ sceneId: scene.id, beat: 0 })
  const [handoff, setHandoff] = useState<{ from: DOMRect; to: DOMRect; captionHeight: number }>()
  const prefersReducedMotion = usePresentationReducedMotion()
  const motionReduced = reducedMotion || prefersReducedMotion
  const { backdrop, beats: defaultBeats } = direction[scene.kind]
  const conclaveArrival = scene.kind === 'conclave-arrival'
  const conclaveSeal = scene.kind === 'conclave-seal'
  const conclaveCast =
    (conclaveArrival || conclaveSeal) && !scene.concealed ? scene.cast : undefined
  const knownConclave = conclaveCast?.filter(({ concealed }) => !concealed) ?? []
  const arrivalBeats =
    conclaveArrival && conclaveCast?.length
      ? conclaveOpeningBeats(conclaveCast, scene.conclaveOpening !== false)
      : undefined
  const offer = scene.kind === 'recruitment-offer' ? scene.recruitment : undefined
  const answer = scene.kind === 'recruitment-answer' ? scene.recruitment : undefined
  const ultimatumAnswer = answer?.kind === 'ultimatum' ? answer : undefined
  const deliveryBeats = ultimatumAnswer?.showDelivery ? hotelArrivalBeats.length : 0
  const subject = scene.concealed || scene.subject?.concealed ? undefined : scene.subject
  const departure = scene.kind === 'departure'
  const cut =
    departure && scene.role === 'Betrayer' && subject && !motionReduced
      ? betrayalRevealCut(scene.id)
      : undefined
  const betrayal = cut && betrayalRevealCuts[cut]
  const beats: readonly SceneBeat[] = betrayal
    ? [...betrayal.beats, ...defaultBeats.slice(2)]
    : offer?.kind === 'ultimatum'
      ? ultimatumBeats
      : ultimatumAnswer
        ? deliveryBeats
          ? [...hotelArrivalBeats, ...ultimatumReply]
          : ultimatumReply
        : (arrivalBeats ?? defaultBeats)
  const beat = motionReduced ? beats.length - 1 : position.sceneId === scene.id ? position.beat : 0
  const current = beats[beat]
  const betrayalBeat = betrayal ? betrayal.beats[beat] : undefined
  const betrayalPhase = betrayalBeat?.phase
  const betrayalCue = betrayalBeat?.cue
  const betrayalTurn =
    betrayalPhase === 'turn' || betrayalPhase === 'hood' || betrayalPhase === 'verdict'
  const hold = betrayal
    ? current.hold
    : departure && beat === 1 && scene.role === 'Betrayer'
      ? betrayerRevealHold
      : scene.repeat && scene.kind !== 'conclave-shadow'
        ? Math.min(current.hold ?? 0, 480)
        : current.hold
  const complete = beat === beats.length - 1
  const castleTransition = scene.kind === 'nightfall' || scene.kind === 'castle-wakes'
  const timedScene = castleTransition || conclaveArrival || scene.kind === 'conclave-shadow'
  const fadeOut = castleTransition && complete && !motionReduced
  const arrival = arrivalBeats?.[beat]
  const revealedConclave = conclaveRevealed(conclaveCast ?? [], arrival?.visibleCount)
  const deathLetter = scene.kind === 'death-letter'
  const hallVerdict = scene.kind === 'great-hall-verdict'
  const hotelSequence = deathLetter || Boolean(offer || deliveryBeats)
  const deliveryShot = deliveryBeats > 0 && beat < deliveryBeats
  const replyBeat = beat - deliveryBeats
  const visitor =
    (offer?.kind === 'ultimatum' && beat >= hotelArrivalBeats.length) ||
    (Boolean(ultimatumAnswer) && replyBeat === 0)
  const visitorRevealed = Boolean(ultimatumAnswer) || complete
  const faceToFaceAnswer = Boolean(ultimatumAnswer && replyBeat === 1 && !complete)
  const ultimatumDialogue = faceToFaceAnswer
    ? t(ultimatumAnswer?.accepted ? 'I will join you.' : 'I will stay Loyal.')
    : ultimatumAnswer?.showDelivery && replyBeat === 0
      ? t('Join me or leave the castle at dawn.')
      : undefined
  const hotelOfferKind = offer?.kind ?? (deliveryBeats ? 'ultimatum' : undefined)
  const recruitmentLetter =
    (offer?.kind === 'invitation' && complete) || (answer?.kind === 'invitation' && !complete)
  const recruitmentChoice = !!offer && complete && Boolean(onRecruitmentAnswer)
  const art = scene.backdrop ?? backdrop
  const hotelLook = hotelSequence && subject ? cinematicLookId(subject) : undefined
  const hotelPortrait = hotelSequence ? subject?.portrait : undefined
  const stageBeat =
    motionReduced && scene.kind === 'departure'
      ? 1
      : betrayal && betrayalBeat
        ? Number(beat > 0)
        : betrayal
          ? 2 + beat - betrayal.beats.length
          : motionReduced && scene.kind === 'conclave-seal'
            ? 1
            : beat
  const finale = scene.kind === 'finale'
  const reveal = departure && stageBeat < 2
  const revealRole =
    reveal && stageBeat === 1 && (!betrayal || betrayalPhase === 'verdict') ? scene.role : undefined
  const exitIdent = departure && stageBeat === 3
  const showCaption = !hallVerdict && (!departure || reveal)
  const showContinue =
    !hallVerdict && !finale && complete && !exitIdent && !timedScene && !recruitmentChoice
  const showSkip = !finale && !exitIdent && (!complete || (timedScene && !motionReduced))
  const roleCue = betrayalsRoleRevealCue(
    scene.role === 'Loyal' ? 'loyal' : scene.role === 'Betrayer' ? 'betrayer' : null
  )
  const resultTitle = answer?.showDelivery
    ? answer.accepted
      ? 'The ultimatum was accepted'
      : 'The ultimatum was refused'
    : answer?.accepted
      ? 'You joined the Betrayers'
      : 'You stayed Loyal'
  const sceneTitle =
    answer && (complete || (!deliveryBeats && beat === 0))
      ? resultTitle
      : complete
        ? scene.title
        : beat === 0
          ? scene.openingTitle
          : undefined
  let title = t(sceneTitle ?? current.title)
  if (departure && subject) title = subject.name
  else if (!sceneTitle && arrival?.focusId) title = current.title
  const recruitmentCaption =
    offer?.kind === 'ultimatum'
      ? t(
          offer.continueTonight
            ? '{name} is the last Betrayer. Vote with them tonight or leave at dawn.'
            : '{name} is the last Betrayer. Join them or leave the castle at dawn.',
          { name: offer.recruiter?.name ?? t('Your visitor') }
        )
      : offer
        ? t('Join the Betrayers or stay Loyal.')
        : answer && complete
          ? answer.continueTonight
            ? t('Choose tonight’s target together at the Conclave.')
            : answer.accepted
              ? t('Your allegiance now lies with the Conclave.')
              : answer.kind === 'ultimatum'
                ? answer.showDelivery
                  ? t('{name} refused and will leave at dawn.', {
                      name: subject?.name ?? t('A guest'),
                    })
                  : t('You will leave the castle at dawn.')
                : t('You set the letter aside. Everyone stays in the castle tonight.')
          : undefined
  const caption =
    betrayal && betrayalBeat
      ? betrayalPhase === 'verdict'
        ? t(betrayal.confession)
        : !betrayalTurn
          ? t(betrayal.misdirect)
          : undefined
      : departure
        ? reveal && stageBeat === 1
          ? scene.role
            ? t('“I was a {role}.”', { role: t(scene.role) })
            : t('The role stays sealed.')
          : scene.role && stageBeat === 0
            ? t('“Now that my game is over, you should know…”')
            : t('Banished')
        : deathLetter && beat === 4 && subject
          ? subject.human
            ? t('You have been murdered.')
            : t('{name} has been murdered.', { name: subject.name })
          : (ultimatumDialogue ??
            (complete &&
              (recruitmentCaption ??
                (scene.subtitle === undefined ? undefined : t(scene.subtitle)) ??
                (conclaveArrival && knownConclave.length > 0
                  ? knownConclave.map(({ name }) => name).join(' · ')
                  : undefined))))

  function startDepartureWalk() {
    if (finished.current || departureWalkStarted.current) return
    departureWalkStarted.current = true
    onDepartureWalkChange?.(scene.id)
  }

  function finish(completion: CinematicCompletion = 'played') {
    if (finished.current) return
    finished.current = true
    if (departureWalkStarted.current) onDepartureWalkChange?.(undefined)
    if (cut) onDepartureBetrayalChange?.(undefined)
    onComplete(completion)
  }

  function goToBeat(beat: number) {
    setPosition({ sceneId: scene.id, beat })
  }

  function skipScene() {
    if (offer) {
      if (!complete) goToBeat(beats.length - 1)
    } else if (conclaveSeal && !complete) goToBeat(beats.length - 1)
    else finish('skipped')
  }

  const autoFinish = useEffectEvent(finish)

  function continueScene() {
    if (handoff) return
    const target = subject && getRosterSeat?.(subject.id)
    const card = dialog.current?.querySelector('.betrayals-cine__verdict')
    if (motionReduced || (!deathLetter && !hallVerdict) || !target || !card) {
      finish(motionReduced ? 'skipped' : 'played')
      return
    }
    const from = card.getBoundingClientRect()
    const to = target.getBoundingClientRect()
    if (from.width && from.height && to.width && to.height) {
      const captionHeight =
        card.querySelector('.betrayals-cine__verdict-copy')?.getBoundingClientRect().height ?? 0
      setHandoff({ from, to, captionHeight })
    } else finish()
  }

  const landVerdict = useEffectEvent(continueScene)
  useEffect(() => {
    if (!hallVerdict) return
    const timer = window.setTimeout(landVerdict, motionReduced ? 1700 : 1400)
    return () => window.clearTimeout(timer)
  }, [hallVerdict, motionReduced, scene.id])

  useEffect(() => {
    if (!handoff) return
    const timer = window.setTimeout(() => autoFinish(), handoffDuration)
    return () => window.clearTimeout(timer)
  }, [handoff])

  useEffect(() => {
    if (!exitIdent) return
    const timer = window.setTimeout(() => autoFinish(), banishmentIdentDuration)
    return () => window.clearTimeout(timer)
  }, [exitIdent])

  useEffect(() => {
    if (!departure || motionReduced) return
    void preloadImage(banishmentCoin)
    void preloadImage(waxEnvelope)
    if (scene.role === 'Loyal' || cut === 'wings') {
      void preloadImage(wings)
      void preloadImage(halo)
    }
    if (cut === 'wings') void preloadImage(thornHalo)
    if (cut === 'hood') void preloadImage(betrayerHood)
    if (!cut && scene.role === 'Betrayer') void preloadImage(curtain)
  }, [cut, departure, motionReduced, scene.role])

  useEffect(() => {
    if (motionReduced || !hotelSequence) return
    const hasSubject = Boolean(hotelLook || hotelPortrait)
    const hotelShots = hotelOfferKind === 'ultimatum' ? hotelArrivalBeats.length : beats.length
    for (let shot = 0; shot < hotelShots; shot++)
      void preloadImage(hotelShot(shot, hotelLook, scene.nightRoom, hasSubject, hotelOfferKind).src)
    const outside = hotelBedroomWeather(scene.nightRoom, scene.weather)
    for (const side of hotelCurtainSides(scene.nightRoom?.angle))
      void preloadImage(import.meta.env.BASE_URL + hotelCurtainPath(side, false, outside))
    if (deathLetter) void preloadImage(murderedStamp)
    if (offer?.kind === 'ultimatum') {
      void preloadImage(sceneArt + 'conclave/hood-lift.webp')
      const look = offer.recruiter && cinematicLookId(offer.recruiter)
      if (look) void preloadImage(sceneArt + 'conclave/' + look + '-speaking.webp')
    }
  }, [
    beats.length,
    deathLetter,
    hotelSequence,
    motionReduced,
    hotelLook,
    hotelPortrait,
    hotelOfferKind,
    offer,
    scene.nightRoom,
    scene.weather,
  ])

  useEffect(() => {
    if (motionReduced || !ultimatumAnswer || !subject) return
    void preloadImage(sceneArt + 'hotel-chair.webp')
    const look = cinematicLookId(subject)
    if (look) void preloadImage(sceneArt + 'conclave/' + look + '-speaking.webp')
  }, [motionReduced, subject, ultimatumAnswer])

  useLayoutEffect(() => {
    const element = dialog.current
    if (!element) return
    element.showModal?.()
    if (!element.open) element.setAttribute('open', '')
    frame.current?.focus({ preventScroll: true })
    return () => {
      element.close?.()
      element.removeAttribute('open')
    }
  }, [])

  useEffect(() => {
    if (motionReduced || !hold) return
    const timer = window.setTimeout(() => {
      if (!finished.current) setPosition({ sceneId: scene.id, beat: beat + 1 })
    }, hold)
    return () => window.clearTimeout(timer)
  }, [beat, hold, motionReduced, scene.id])

  useEffect(() => {
    if (
      !complete ||
      finale ||
      offer ||
      hallVerdict ||
      (!timedScene && (!autoAdvance || motionReduced || departure))
    )
      return
    const lastBeatHold = motionReduced
      ? 0
      : castleTransition
        ? castleTransitionHold + castleTransitionFade
        : conclaveArrival
          ? conclaveTableHold
          : scene.kind === 'conclave-shadow'
            ? 2450
            : scene.kind === 'interlude'
              ? 2200
              : 900
    const timer = window.setTimeout(
      () => autoFinish(motionReduced ? 'skipped' : 'played'),
      lastBeatHold
    )
    return () => window.clearTimeout(timer)
  }, [
    autoAdvance,
    castleTransition,
    complete,
    conclaveArrival,
    departure,
    finale,
    hallVerdict,
    motionReduced,
    offer,
    scene.kind,
    timedScene,
  ])

  useEffect(() => {
    const cueId = scene.id + ':' + beat
    if (lastCue.current === cueId) return
    lastCue.current = cueId
    if (finale && complete) {
      onFinaleReveal?.(scene.id)
    } else if (betrayalCue === 'betrayer') {
      onDepartureBetrayalChange?.(scene.id)
      playEffect?.(roleCue, 0.82)
    } else if (betrayalCue === 'loyal') {
      playEffect?.(betrayalsRoleRevealCue('loyal'), 0.82)
    } else if (betrayalCue === 'laugh') {
      playEffect?.('minigame:risk_wheel_666', 0.46)
    } else if (departure && !betrayal && stageBeat === 1) playEffect?.(roleCue, 0.82)
    else if (answer && complete && !motionReduced) {
      const sound = answer.accepted
        ? 'conclave_seal'
        : answer.kind === 'ultimatum'
          ? 'door'
          : 'conclave_cloth'
      playEffect?.('tv:ceremony_' + sound, 0.57)
    } else if (current.cue)
      playEffect?.(
        'tv:ceremony_' + current.cue,
        conclaveCast?.length ? conclaveCueVolume(current.cue) : 0.6
      )
  }, [
    answer,
    beat,
    betrayal,
    betrayalCue,
    complete,
    conclaveCast,
    current.cue,
    departure,
    finale,
    motionReduced,
    onDepartureBetrayalChange,
    onFinaleReveal,
    playEffect,
    roleCue,
    scene.id,
    scene.kind,
    stageBeat,
  ])

  return (
    <dialog
      ref={dialog}
      className="betrayals-cine"
      aria-labelledby={showCaption ? titleId : undefined}
      aria-label={showCaption ? undefined : t(hallVerdict ? current.title : 'The Big Eye')}
      data-scene={scene.kind}
      data-recruitment-kind={scene.recruitment?.kind}
      data-recruitment-choice={recruitmentChoice || undefined}
      data-recruitment-response={answer && (answer.accepted ? 'accepted' : 'declined')}
      data-beat={beat}
      data-weather={scene.weather ?? 'clear'}
      data-reduced={motionReduced}
      data-fade-out={fadeOut || undefined}
      data-fade-backdrop={(fadeOut && fadeToGame) || undefined}
      style={
        fadeOut
          ? ({
              '--cine-out-hold': castleTransitionHold + 'ms',
              '--cine-out-duration': castleTransitionFade + 'ms',
            } as CSSProperties)
          : undefined
      }
      data-handoff={Boolean(handoff) || undefined}
      data-reveal={reveal || undefined}
      data-verdict-beat={(reveal && stageBeat === 1) || undefined}
      data-role-revealed={revealRole?.toLowerCase()}
      data-betrayal-cut={cut}
      data-betrayal-turn={betrayalTurn || undefined}
      data-betrayal-hood={betrayalPhase === 'hood' || undefined}
      onCancel={(event) => {
        event.preventDefault()
        if (showSkip) skipScene()
      }}
    >
      <div ref={frame} className="betrayals-cine__frame" tabIndex={-1}>
        {finale ? (
          <BetrayalsFinale
            title={title}
            titleId={titleId}
            verdict={scene.verdict}
            result={scene.finaleResult}
            loyalSweep={scene.loyalSweep}
            winners={scene.winners}
            winnerPayouts={scene.winnerPayouts}
            revealedBetrayers={scene.revealedBetrayers}
            revealed={complete}
            reducedMotion={motionReduced}
            onEnd={continueScene}
          />
        ) : conclaveCast?.length ? (
          <ConclaveFilm
            cast={conclaveCast}
            frame={conclaveSeal && stageBeat > 0 ? 'sealed' : (arrival?.frame ?? 'table')}
            revealed={revealedConclave}
            focusId={arrival?.focusId}
            reducedMotion={motionReduced}
          />
        ) : scene.kind === 'conclave-shadow' ? (
          <div className="betrayals-cine__shadow-conclave" aria-hidden="true">
            <img className="betrayals-cine__backdrop" src={art} alt="" />
            <img
              className="betrayals-cine__shadow-hood"
              src={sceneArt + 'conclave/seated-quarter.webp'}
              alt=""
            />
            <div className="betrayals-cine__grade" />
          </div>
        ) : scene.kind === 'nightfall' || scene.kind === 'castle-wakes' ? (
          <CastleNightfall
            shot={scene.castleNightShot}
            weather={scene.weather ?? 'clear'}
            reducedMotion={motionReduced}
            morningFrom={
              scene.kind === 'castle-wakes' ? (scene.nightWeather ?? 'clear') : undefined
            }
          />
        ) : visitor ? (
          <RecruitmentVisitor
            key={visitorRevealed ? 'revealed-visitor' : 'hooded-visitor'}
            recruiter={offer?.recruiter ?? answer?.recruiter}
            revealed={visitorRevealed}
          />
        ) : faceToFaceAnswer ? (
          <RecruitmentVisitor key="guest-answer" recruiter={subject} revealed answering />
        ) : recruitmentLetter ? (
          <HotelCamera
            key="recruitment-letter"
            beat={4}
            offer="invitation"
            invitationAnswer={answer?.accepted}
            reducedMotion={motionReduced}
          />
        ) : answer && !deliveryShot ? (
          <RecruitmentReplyShot kind={answer.kind} accepted={Boolean(answer.accepted)} />
        ) : hotelSequence ? (
          <HotelCamera
            key={beat}
            beat={beat}
            lookId={hotelLook}
            nightRoom={scene.nightRoom}
            portrait={hotelPortrait}
            weather={scene.weather}
            offer={hotelOfferKind}
            reducedMotion={motionReduced}
          />
        ) : (
          scene.kind !== 'round-table' &&
          (!departure || reveal) && (
            <div className="betrayals-cine__camera" aria-hidden="true">
              <img className="betrayals-cine__backdrop" src={reveal ? chamber : art} alt="" />
              {scene.kind === 'sunset' && scene.weather && (
                <WeatherAtmosphere weather={scene.weather} reducedMotion={motionReduced} />
              )}
              <div className="betrayals-cine__grade" />
            </div>
          )
        )}
        {!finale && (
          <div className="betrayals-cine__stage">
            <Stage
              scene={scene}
              beat={stageBeat}
              reducedMotion={motionReduced}
              revealRole={revealRole}
              falseLoyal={cut === 'wings' && stageBeat === 1}
              hoodCut={cut === 'hood'}
              betrayalTurn={betrayalTurn}
            />
          </div>
        )}
        {!cut && reveal && stageBeat === 1 && scene.role === 'Betrayer' && !motionReduced && (
          <div className="betrayals-cine__curtain" aria-hidden="true">
            <div className="betrayals-cine__curtain-drop">
              <img src={curtain} alt="" draggable={false} />
            </div>
          </div>
        )}
        {departure && stageBeat === 2 && (
          <BanishmentExitFilm
            castId={subject && ceremonyCharacter(subject)}
            name={subject?.name}
            onStart={startDepartureWalk}
            onComplete={() => goToBeat(beats.length - 1)}
          />
        )}
        {exitIdent && <BanishmentIdent />}
        {!finale && (
          <>
            <div className="betrayals-cine__edge" aria-hidden="true" />
            {showCaption && (
              <div className="betrayals-cine__caption" aria-live="polite" aria-atomic="true">
                <div key={title + ':' + (caption || '')} className="betrayals-cine__caption-beat">
                  <h2 id={titleId} hidden={!title}>
                    {title || t('The Conclave')}
                  </h2>
                  {betrayalPhase === 'verdict' && (
                    <strong className="betrayals-cine__betrayer-verdict">{t('Betrayer')}</strong>
                  )}
                  {scene.teamBank !== undefined && (
                    <p>
                      {t('Round banked')} · {scene.teamBank.toLocaleString(language)}
                    </p>
                  )}
                  {caption && <p>{caption}</p>}
                </div>
              </div>
            )}
            <div className="betrayals-cine__controls">
              {recruitmentChoice && offer ? (
                <>
                  <button
                    type="button"
                    className="betrayals-ceremony-action--secondary"
                    onClick={() => onRecruitmentAnswer?.(false)}
                  >
                    {t(recruitmentDeclineLabel(offer.kind, false))}
                  </button>
                  <button
                    type="button"
                    className="betrayals-ceremony-action--primary"
                    onClick={() => onRecruitmentAnswer?.(true)}
                  >
                    {t('Join the Betrayers')}
                  </button>
                </>
              ) : (
                showContinue && (
                  <button
                    type="button"
                    className="betrayals-ceremony-action--primary"
                    onClick={continueScene}
                  >
                    {t('Continue')}
                  </button>
                )
              )}
            </div>
          </>
        )}
      </div>
      {handoff && subject && (
        <div
          className="betrayals-cine__handoff"
          aria-hidden="true"
          style={
            {
              '--exit-from-x': handoff.from.left + 'px',
              '--exit-from-y': handoff.from.top + 'px',
              '--exit-from-w': handoff.from.width + 'px',
              '--exit-from-h': handoff.from.height + 'px',
              '--exit-to-x': handoff.to.left + 'px',
              '--exit-to-y': handoff.to.top + 'px',
              '--exit-to-w': handoff.to.width + 'px',
              '--exit-to-h': handoff.to.height + 'px',
              '--exit-caption-height': handoff.captionHeight + 'px',
              '--exit-handoff-duration': handoffDuration + 'ms',
            } as CSSProperties
          }
        >
          <CinematicPortraitVerdict subject={subject} stamp="murdered" />
        </div>
      )}
      {showSkip && (
        <BetrayalsCinematicSkipButton
          ariaLabel={t(offer ? 'Skip to decision' : 'Skip cinematic')}
          label={t('Skip')}
          onClick={skipScene}
        />
      )}
    </dialog>
  )
}

export function BriefRosterExit({
  scene,
  onComplete,
  playEffect,
}: {
  scene: CinematicSceneData
  onComplete: () => void
  playEffect?: (key: string, volume?: number) => void
}) {
  const { t } = useBetrayalsLanguage()
  const dialog = useRef<HTMLDialogElement>(null)
  const finished = useRef(false)
  const sounded = useRef(false)
  const titleId = useId()
  const night = scene.kind !== 'departure'

  function finish() {
    if (finished.current) return
    finished.current = true
    onComplete()
  }

  const autoFinish = useEffectEvent(finish)
  const playDeparture = useEffectEvent(() => {
    if (night || sounded.current) return
    sounded.current = true
    const role = scene.role === 'Loyal' ? 'loyal' : scene.role === 'Betrayer' ? 'betrayer' : null
    playEffect?.(betrayalsRoleRevealCue(role), 0.82)
  })
  useEffect(() => {
    const element = dialog.current
    if (!element) return
    element.showModal?.()
    if (!element.open) element.setAttribute('open', '')
    playDeparture()
    const timer = window.setTimeout(() => autoFinish(), 1200)
    return () => {
      window.clearTimeout(timer)
      element.close?.()
      element.removeAttribute('open')
    }
  }, [])

  return (
    <dialog
      ref={dialog}
      className="betrayals-brief-exit"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        finish()
      }}
    >
      <strong id={titleId}>
        {t(night ? '{name} was eliminated at night' : '{name} was banished', {
          name: scene.subject?.name ?? t('A contestant'),
        })}
        {scene.role ? ' · ' + t(scene.role) : ''}
      </strong>
      <BetrayalsCinematicSkipButton
        ariaLabel={t('Skip elimination')}
        label={t('Skip')}
        onClick={finish}
      />
    </dialog>
  )
}
