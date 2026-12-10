import { useEffect, useRef, useState, type FormEvent } from 'react'
import HousematesBioCinematic from '../components/HousematesBioCinematic/HousematesBioCinematic'
import KolequantSplash from '../components/KolequantSplash/KolequantSplash'
import { usePresentationReducedMotion } from '../services/presentation/usePresentationReducedMotion'
import type { BetrayalsUtilities } from './betrayalsPreferences'
import {
  BetrayalsUtilityChips,
  BetrayalsUtilityPanel,
  UtilityIcon,
  type BetrayalsProfileControls,
} from './BetrayalsUtilities'
import type { BetrayalsMilestones } from './BetrayalsAchievements'
import { ObservatoryWindow } from './ObservatoryWindow'
import { BetrayalsChristmasCandle, BetrayalsChristmasHat } from './BetrayalsChristmas'
import { BetrayalsWelcomeOfferDialog } from './BetrayalsWelcomeOfferDialog'
import { christmasCandleExitMs, useBetrayalsChristmas } from './useBetrayalsChristmas'
import { useObservatorySky } from './observatoryWeather'
import type { BetrayalsStoreFocus } from './betrayalsNavigation'
import { CASTLE_ROLE_CATALOG, CASTLE_ROLE_PLAYTEST, type CastleRolePreview } from './castleRoles'
import { IS_BETRAYALS_QA_BUILD } from './qaBuild'
import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'
import { BETRAYALS_SHARE_URL, shareBetrayals } from './betrayalsShare'
import './betrayalsHome.css'
import './ceremonyActions.css'

export type CastleRolesPreview = 'off' | 'standard' | 'random' | CastleRolePreview

const castleRolesPreviewOptions: readonly (readonly [CastleRolesPreview, string])[] = [
  ['off', IS_BETRAYALS_QA_BUILD ? 'Use season settings' : 'Off'],
  ...(IS_BETRAYALS_QA_BUILD
    ? ([
        ['standard', 'Standard season'],
        ['loyal', 'Play as Loyal'],
        ['betrayer', 'Play as Betrayer'],
      ] as const)
    : []),
  ['random', 'Random Castle Roles deal'],
  ...CASTLE_ROLE_PLAYTEST.map((id) => [id, `Play as ${CASTLE_ROLE_CATALOG[id].title}`] as const),
]

const observatory = import.meta.env.BASE_URL + 'assets/betrayals/observatory.jpg'
const splashSession = 'betrayals.observatoryOpening.v1'
let openingSeen = false

function hasSeenOpening() {
  try {
    return openingSeen || window.sessionStorage.getItem(splashSession) === 'true'
  } catch {
    return openingSeen
  }
}

type HomeProps = {
  utilities: BetrayalsUtilities
  profiles?: BetrayalsProfileControls
  market?: import('./BetrayalsStore').BetrayalsStoreProps
  onOpenStore?: () => void
  onUpgrade?: (product: BetrayalsStoreFocus) => void
  milestones?: BetrayalsMilestones
  name: string
  onNameChange: (name: string) => void
  castleRolesPreview?: { value: CastleRolesPreview; onChange: (value: CastleRolesPreview) => void }
  seasonState?: 'active' | 'settled'
  onReplayTutorial: () => void
  firstSeasonOffer?: {
    signedIn?: boolean
    status?: 'checking' | 'unavailable'
    onDismiss: () => void
    prepareStandardSeason: () => () => void
  }
  prepareNewSeason: () => () => void
  onReturnToSeason: () => void
  onResumeLegacy?: () => void
}

export function BetrayalsHome({
  utilities,
  profiles,
  market,
  onOpenStore,
  onUpgrade,
  milestones,
  name,
  onNameChange,
  castleRolesPreview,
  seasonState,
  onReplayTutorial,
  firstSeasonOffer,
  prepareNewSeason,
  onReturnToSeason,
  onResumeLegacy,
}: HomeProps) {
  const { t } = useBetrayalsLanguage()
  const westLantern = useRef<HTMLSpanElement>(null)
  const eastLantern = useRef<HTMLSpanElement>(null)
  const [backdropReady, setBackdropReady] = useState(false)
  const [playersOpen, setPlayersOpen] = useState(false)
  const [shareResult, setShareResult] = useState<Awaited<ReturnType<typeof shareBetrayals>>>()
  const sharing = useRef(false)
  const [opening, setOpening] = useState(() => !!profiles && !hasSeenOpening())
  const [candle, setCandle] = useState<'lit' | 'extinguishing' | 'out'>('lit')
  const [offerStep, setOfferStep] = useState<'offer' | 'confirm'>()
  const seasonEntryTimer = useRef<number | null>(null)
  const christmas = useBetrayalsChristmas()
  const systemReducedMotion = usePresentationReducedMotion()
  const reducedMotion = utilities.preferences.reducedMotion || systemReducedMotion
  const { current: windowSky, previous: previousSky } = useObservatorySky()
  const showSplash = opening && !reducedMotion

  function finishOpening() {
    openingSeen = true
    try {
      window.sessionStorage.setItem(splashSession, 'true')
    } catch {
      // Remember the opening for the lifetime of this page.
    }
    setOpening(false)
  }

  useEffect(() => {
    if (!opening) return
    const timeout = window.setTimeout(finishOpening, reducedMotion ? 0 : 6500)
    return () => window.clearTimeout(timeout)
  }, [opening, reducedMotion])

  useEffect(() => {
    return () => {
      if (seasonEntryTimer.current !== null) window.clearTimeout(seasonEntryTimer.current)
    }
  }, [])

  const player = profiles?.player
  const setup = profiles && !player?.portrait ? profiles : undefined
  const continuing = seasonState === 'active'
  const offer = !setup && !continuing ? firstSeasonOffer : undefined
  const dialogStep = offer && (offer.status ?? offerStep)
  const waitingForAccount = offer && offer.signedIn === undefined
  const actionLabel = setup
    ? player
      ? 'Choose your look'
      : 'Create profile'
    : continuing
      ? 'Continue season'
      : 'Start season'

  function selectPrimaryAction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (seasonEntryTimer.current !== null || waitingForAccount || dialogStep) return
    if (setup) {
      setup.openDressingRoom()
      return
    }

    if (offer?.signedIn === false) {
      setOfferStep('offer')
      return
    }
    enterCastle(continuing ? onReturnToSeason : prepareNewSeason())
  }

  function enterCastle(enterSeason: () => void) {
    if (seasonEntryTimer.current !== null) return
    if (!christmas || reducedMotion || candle === 'out') {
      enterSeason()
      return
    }

    setCandle('extinguishing')
    seasonEntryTimer.current = window.setTimeout(() => {
      seasonEntryTimer.current = null
      setCandle('out')
      enterSeason()
    }, christmasCandleExitMs)
  }

  async function shareGame() {
    if (sharing.current) return
    sharing.current = true
    setShareResult(undefined)
    try {
      setShareResult(
        await shareBetrayals(
          t('The Big Eye: Betrayals'),
          t('Enter the castle. Decide whom to trust.')
        )
      )
    } finally {
      sharing.current = false
    }
  }

  return (
    <>
      {showSplash && (
        <KolequantSplash
          duration={3400}
          ready={backdropReady}
          progress={backdropReady ? 100 : 0}
          status={t('Lighting the castle lanterns…')}
          lanternTargets={[westLantern, eastLantern]}
          onFinish={finishOpening}
        />
      )}
      {playersOpen && (
        <HousematesBioCinematic variant="betrayals" onComplete={() => setPlayersOpen(false)} />
      )}
      {offer && dialogStep && profiles && (
        <BetrayalsWelcomeOfferDialog
          key={dialogStep}
          step={dialogStep}
          reducedMotion={reducedMotion}
          onClose={() => {
            setOfferStep(undefined)
            offer.onDismiss()
          }}
          onSignIn={() => {
            setOfferStep(undefined)
            profiles.openAccount('welcome')
          }}
          onCancelOffer={() => setOfferStep('confirm')}
          onRetry={() => enterCastle(prepareNewSeason())}
          onStandard={() => {
            setOfferStep(undefined)
            offer.onDismiss()
            enterCastle(offer.prepareStandardSeason())
          }}
        />
      )}
      <main
        className="betrayals-layout betrayals-home"
        data-betrayals-motion={reducedMotion ? 'reduced' : undefined}
        inert={showSplash}
      >
        <div className="betrayals-home__scene" aria-hidden="true">
          <div className="betrayals-home__art">
            <img
              src={observatory}
              alt=""
              fetchPriority="high"
              width="941"
              height="1672"
              onLoad={() => setBackdropReady(true)}
              onError={() => setBackdropReady(true)}
            />
            <ObservatoryWindow
              view={windowSky}
              previous={previousSky}
              reducedMotion={reducedMotion}
            />
            {christmas && <BetrayalsChristmasCandle extinguishing={candle !== 'lit'} />}
            <span
              ref={westLantern}
              className="betrayals-home__lantern betrayals-home__lantern--west"
            >
              <span className="betrayals-home__flame" />
            </span>
            <span
              ref={eastLantern}
              className="betrayals-home__lantern betrayals-home__lantern--east"
            >
              <span className="betrayals-home__flame" />
            </span>
          </div>
        </div>
        {player && profiles && (
          <button
            type="button"
            className="betrayals-home__compass"
            aria-label={t('Profile')}
            title={t('Profile')}
            onClick={profiles.openProfile}
          >
            <span className="betrayals-home__compass-dial" aria-hidden="true">
              {player.portrait ? (
                <img src={player.portrait} alt="" />
              ) : (
                <UtilityIcon kind="profile" />
              )}
            </span>
          </button>
        )}
        <div className="betrayals-home__entrance">
          <div className="betrayals-home__identity">
            <div className="betrayals-home__brand">
              <span className="betrayals-eye" aria-hidden="true" />
              <p>The Big Eye</p>
            </div>
            <h1>
              {t('Betrayals')}
              {christmas && <BetrayalsChristmasHat />}
            </h1>
            {IS_BETRAYALS_QA_BUILD && <p className="betrayals-home__qa-label">QA build</p>}
          </div>
          <form className="betrayals-home__controls" onSubmit={selectPrimaryAction}>
            {!profiles && !continuing && (
              <label className="betrayals-home__guest">
                {t('Your name')}
                <input
                  value={name}
                  maxLength={24}
                  autoComplete="nickname"
                  onChange={(event) => onNameChange(event.target.value)}
                />
              </label>
            )}
            {castleRolesPreview && !setup && !continuing && (
              <label className="betrayals-home__guest">
                {IS_BETRAYALS_QA_BUILD ? 'QA starting role' : 'Castle Roles playtest'}
                <select
                  value={castleRolesPreview.value}
                  onChange={(event) => {
                    const option = castleRolesPreviewOptions.find(
                      ([value]) => value === event.currentTarget.value
                    )
                    if (option) castleRolesPreview.onChange(option[0])
                  }}
                >
                  {castleRolesPreviewOptions.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button
              type="submit"
              className="betrayals-ceremony-action--primary"
              disabled={
                candle === 'extinguishing' || waitingForAccount || dialogStep === 'checking'
              }
            >
              {t(actionLabel)}
            </button>
            <div className="betrayals-home__secondary">
              {(['rules', 'store'] as const).map((panel) => (
                <button
                  key={panel}
                  type="button"
                  className="betrayals-ceremony-action--secondary"
                  aria-haspopup="dialog"
                  onClick={() => {
                    utilities.playEffect('ui:navigate', 0.45)
                    if (panel === 'store' && onOpenStore) onOpenStore()
                    else utilities.openPanel(panel === 'rules' ? 'how-to-play' : panel)
                  }}
                >
                  <UtilityIcon kind={panel} />
                  {t(panel === 'rules' ? 'How to play' : 'Store')}
                </button>
              ))}
            </div>
            {setup ? (
              <button
                type="button"
                className="betrayals-home__link"
                onClick={() => setup.openAccount()}
              >
                {t('Account sign-in')}
              </button>
            ) : onResumeLegacy ? (
              <button type="button" className="betrayals-home__link" onClick={onResumeLegacy}>
                {t('Resume previous season')}
              </button>
            ) : null}
            <div className="betrayals-home__shortcuts">
              <BetrayalsUtilityChips
                utilities={utilities}
                showStore={false}
                showAchievements
                onOpenPlayers={() => setPlayersOpen(true)}
                onShare={() => void shareGame()}
              />
              <span className="betrayals-home__share-status" role="status">
                {shareResult === 'opened' && t('Share sheet opened.')}
                {shareResult === 'copied' && t('Link copied.')}
                {shareResult === 'manual' && t('Copy this link to share the game.')}
              </span>
              {shareResult === 'manual' && (
                <input
                  className="betrayals-home__share-link"
                  aria-label={t('Game link')}
                  value={BETRAYALS_SHARE_URL}
                  readOnly
                  onFocus={(event) => event.currentTarget.select()}
                />
              )}
            </div>
          </form>
        </div>
        <BetrayalsUtilityPanel
          utilities={utilities}
          profiles={profiles}
          milestones={milestones}
          market={market}
          onUpgrade={onUpgrade}
          onReplayTutorial={onReplayTutorial}
        />
      </main>
    </>
  )
}
