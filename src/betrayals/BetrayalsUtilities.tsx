import { useEffect, useRef, useState } from 'react'
import { BETRAYALS_PORTRAITS, getBetrayalsPortrait } from './betrayalsPreferences'
import type { BetrayalsUtilities } from './betrayalsPreferences'
import { FREE_BETRAYALS_LOOK_IDS, type BetrayalsLookId } from './betrayalsAppearance'
import BetrayalsStore, { type BetrayalsStoreProps } from './BetrayalsStore'
import BetrayalsSettings from './BetrayalsSettings'
import { BetrayalsRules } from './BetrayalsRules'
import { BetrayalsAchievements, type BetrayalsMilestones } from './BetrayalsAchievements'
import type { BetrayalsStoreFocus } from './betrayalsNavigation'
import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'
import type { BetrayalsWallet } from './profileWallet'
import './betrayalsUtilities.css'

export type BetrayalsProfileControls = {
  player?: { id: string; name: string; portrait?: string; accountId?: string }
  wallet?: BetrayalsWallet
  openProfile: () => void
  openWalletProfile?: () => void
  openDressingRoom: (initialLookId?: BetrayalsLookId) => void
  openAccount: (source?: 'welcome') => void
  continueWithoutWelcomeOffer?: boolean
  openAdvertisingPrivacy?: () => void
}

const utilityGlyphs = {
  achievements:
    'M5 3h6v3a3 3 0 0 1-6 0V3Zm0 1H3v2a2 2 0 0 0 2 2m6-4h2v2a2 2 0 0 1-2 2M8 9v4m-3 0h6',
  rules:
    'M3 2.5h6a3 3 0 0 1 3 3v8H6a3 3 0 0 0-3 0v-11Zm10 0h-1v11h1a3 3 0 0 1 3 0v-11h-3ZM5 5h3m-3 2h3m4-2h2m-2 2h2',
  profile:
    'M10.5 5.2a2.5 2.5 0 1 0-5 0 2.5 2.5 0 0 0 5 0m2 8v-.9c0-2.1-2-3.5-4.5-3.5s-4.5 1.4-4.5 3.5v.9',
  players:
    'M6 7a2.3 2.3 0 1 0 0-4.6A2.3 2.3 0 0 0 6 7Zm5.3-.8a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM1.7 14v-1c0-2 1.7-3.5 4.3-3.5s4.3 1.5 4.3 3.5v1H1.7Zm9-.8c0-1.2-.5-2.2-1.4-2.9.6-.5 1.3-.8 2.3-.8 1.9 0 3.2 1.2 3.2 2.8v.9h-4.1',
  bug: 'M6 5.2a3 3 0 0 1 5.9 0M5 7h8m-9 2h10M2.5 6.5 4.3 8m11.2-1.5L13.7 8M2.5 12l2-1m10.8 1 2-1M6 4 4.7 2.5m6.5 1.5 1.5-1.5M5 13.5v-4a3.5 3.5 0 0 1 7 0v4a3.5 3.5 0 0 1-7 0Z',
  share:
    'M11.5 5.5 8.2 7.7m0 2.6 3.3 2.2M7 9a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm9-5a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm0 9a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  music:
    'M6 11.2V4.4l7-1.6v6.8m-7 1.6c0 1-1 1.8-2.2 1.8s-2-.6-2-1.5 1-1.7 2.2-1.7c.8 0 1.5.3 2 .7m7-.9c0 1-1 1.8-2.2 1.8s-2-.6-2-1.5 1-1.7 2.2-1.7c.8 0 1.5.3 2 .7',
  settings:
    'M8 1.8 10.1 4l3 .5.3 3L15 8l-1.6 1.5-.3 3-3 .5L8 15.2 5.9 13l-3-.5-.3-3L1 8l1.6-.5.3-3 3-.5L8 1.8Zm2.2 6.5a2.2 2.2 0 1 0-4.4 0 2.2 2.2 0 0 0 4.4 0Z',
  store: 'M8 1.8 14.2 8 8 14.2 1.8 8 8 1.8Zm0 2.7L11.5 8 8 11.5 4.5 8 8 4.5Z',
}

export function UtilityIcon({ kind }: { kind: keyof typeof utilityGlyphs }) {
  return (
    <svg className="betrayals-utility-icon" viewBox="0 0 16 16" aria-hidden="true">
      <path d={utilityGlyphs[kind]} />
    </svg>
  )
}

export function BetrayalsUtilityChips({
  utilities,
  showSettings = true,
  showStore = true,
  showAchievements = false,
  onOpenPlayers,
  onShare,
}: {
  utilities: BetrayalsUtilities
  showSettings?: boolean
  showStore?: boolean
  showAchievements?: boolean
  onOpenPlayers?: () => void
  onShare?: () => void
}) {
  const { preferences, openPanel, playEffect, toggleMusic } = utilities
  const { t } = useBetrayalsLanguage()
  return (
    <nav className="betrayals-utility-chips" aria-label={t('Game controls')}>
      <button
        type="button"
        aria-pressed={preferences.musicOn}
        aria-label={t('Music')}
        title={t('Music')}
        className="betrayals-utility-chip"
        onClick={toggleMusic}
      >
        <UtilityIcon kind="music" />
        <span className="betrayals-utility-chip__lamp" aria-hidden="true" />
      </button>
      {showAchievements && (
        <button
          type="button"
          aria-label={t('Achievements')}
          aria-haspopup="dialog"
          title={t('Achievements')}
          className="betrayals-utility-chip"
          onClick={() => {
            playEffect('ui:navigate', 0.45)
            openPanel('achievements')
          }}
        >
          <UtilityIcon kind="achievements" />
        </button>
      )}
      {showSettings && (
        <button
          type="button"
          aria-label={t('Settings')}
          title={t('Settings')}
          aria-haspopup="dialog"
          className="betrayals-utility-chip"
          onClick={() => {
            playEffect('ui:navigate', 0.45)
            openPanel('settings')
          }}
        >
          <UtilityIcon kind="settings" />
        </button>
      )}
      {onOpenPlayers && (
        <button
          type="button"
          aria-label={t('Players')}
          title={t('Players')}
          className="betrayals-utility-chip"
          onClick={onOpenPlayers}
        >
          <UtilityIcon kind="players" />
        </button>
      )}
      <a
        className="betrayals-utility-chip"
        aria-label={t('Report a bug')}
        title={t('Report a bug')}
        href="mailto:kolequant@gmail.com?subject=The%20Big%20Eye%3A%20Report%20a%20bug"
      >
        <UtilityIcon kind="bug" />
      </a>
      {onShare && (
        <button
          type="button"
          aria-label={t('Share The Big Eye')}
          title={t('Share The Big Eye')}
          className="betrayals-utility-chip"
          onClick={onShare}
        >
          <UtilityIcon kind="share" />
        </button>
      )}
      {showStore && (
        <button
          type="button"
          aria-label={t('Store')}
          title={t('Store')}
          aria-haspopup="dialog"
          className="betrayals-utility-chip"
          onClick={() => {
            playEffect('ui:navigate', 0.45)
            openPanel('store')
          }}
        >
          <UtilityIcon kind="store" />
        </button>
      )}
    </nav>
  )
}

function Store({
  utilities,
  profiles,
}: {
  utilities: BetrayalsUtilities
  profiles?: BetrayalsProfileControls
}) {
  const { preferences, updatePreferences, playEffect } = utilities
  const { t } = useBetrayalsLanguage()
  return (
    <div className="betrayals-store">
      <p>{t('Choose a free portrait for your next season.')}</p>
      <div className="betrayals-store__portraits" role="group" aria-label={t('Season portraits')}>
        {BETRAYALS_PORTRAITS.filter(({ id }) => FREE_BETRAYALS_LOOK_IDS.includes(id)).map(
          ({ id, name }) => {
            const portrait = getBetrayalsPortrait(id)
            const equipped = profiles
              ? profiles.player?.portrait === portrait
              : preferences.lookId === id
            return (
              <button
                key={id}
                type="button"
                aria-label={name}
                aria-pressed={equipped}
                className="betrayals-store__portrait"
                onClick={() => {
                  playEffect('ui:confirm', 0.45)
                  if (profiles) {
                    utilities.closePanel()
                    profiles.openDressingRoom(id)
                  } else updatePreferences({ lookId: id })
                }}
              >
                <img src={portrait} alt="" width="256" height="256" />
                <strong>{name}</strong>
                <span>{equipped ? t('Equipped') : profiles ? t('Preview') : t('Equip')}</span>
              </button>
            )
          }
        )}
      </div>
      {!profiles && (
        <button
          type="button"
          className="betrayals-store__default"
          aria-label={t('Default portrait')}
          aria-pressed={preferences.lookId === null}
          onClick={() => updatePreferences({ lookId: null })}
        >
          {preferences.lookId === null ? t('Default equipped') : t('Use default portrait')}
        </button>
      )}
    </div>
  )
}

const panelTitles = {
  settings: 'Settings',
  store: 'Store',
  achievements: 'Achievements',
  rules: 'Rules',
  'how-to-play': 'How to play',
}

function UtilityDialog({
  utilities,
  profiles,
  milestones,
  market,
  onUpgrade,
  onReplayTutorial,
}: {
  utilities: BetrayalsUtilities
  profiles?: BetrayalsProfileControls
  milestones?: BetrayalsMilestones
  market?: BetrayalsStoreProps
  onUpgrade?: (product: BetrayalsStoreFocus) => void
  onReplayTutorial?: () => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [previewFocus, setPreviewFocus] = useState<BetrayalsStoreFocus>()
  const { panel, preferences, closePanel } = utilities
  const { t } = useBetrayalsLanguage()
  const title =
    panel === 'store' && market?.section === 'wallet' ? 'Wallet' : panelTitles[panel ?? 'settings']

  function openFeature(product: BetrayalsStoreFocus) {
    if (onUpgrade) {
      onUpgrade(product)
      return
    }
    setPreviewFocus(product)
    utilities.openPanel('store')
  }

  useEffect(() => {
    const node = dialogRef.current
    if (!node) return
    if (typeof node.showModal === 'function') {
      node.showModal()
      return () => node.close()
    }
    node.setAttribute('open', '')
  }, [])

  return (
    <dialog
      ref={dialogRef}
      className="betrayals-utility-dialog"
      data-betrayals-panel={panel}
      data-betrayals-motion={preferences.reducedMotion ? 'reduced' : undefined}
      aria-label={t(title)}
      onCancel={(event) => {
        event.preventDefault()
        closePanel()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) closePanel()
      }}
    >
      <div className="betrayals-utility-dialog__inner">
        <header className="betrayals-utility-dialog__header">
          <h2>
            {panel === 'rules'
              ? t('The Castle Handbook')
              : panel === 'achievements'
                ? t('Hall of Fame')
                : t(title)}
          </h2>
          <button
            type="button"
            className="betrayals-utility-dialog__close"
            aria-label={t(`Close ${title.toLowerCase()}`)}
            onClick={closePanel}
          >
            ×
          </button>
        </header>
        {panel === 'settings' ? (
          <BetrayalsSettings
            utilities={utilities}
            openAdvertisingPrivacy={profiles?.openAdvertisingPrivacy}
            onUpgrade={openFeature}
          />
        ) : panel === 'store' ? (
          market ? (
            <BetrayalsStore {...market} />
          ) : previewFocus ? (
            <BetrayalsStore focusProduct={previewFocus} />
          ) : (
            <Store utilities={utilities} profiles={profiles} />
          )
        ) : panel === 'rules' ? (
          <BetrayalsRules />
        ) : panel === 'how-to-play' ? (
          <div className="betrayals-how-to-play">
            <p>{t('The guide highlights the controls as you play a season.')}</p>
            {onReplayTutorial && (
              <button
                type="button"
                className="betrayals-ceremony-action--primary"
                onClick={onReplayTutorial}
              >
                {t('Replay season tutorial')}
              </button>
            )}
            <button
              type="button"
              className="betrayals-ceremony-action--secondary"
              onClick={() => utilities.openPanel('rules')}
            >
              <UtilityIcon kind="rules" />
              {t('Read the rules')}
            </button>
          </div>
        ) : (
          <BetrayalsAchievements
            milestones={milestones}
            wallet={profiles?.wallet}
            name={profiles?.player?.name}
          />
        )}
      </div>
    </dialog>
  )
}

export function BetrayalsUtilityPanel({
  utilities,
  profiles,
  milestones,
  market,
  onUpgrade,
  onReplayTutorial,
}: {
  utilities: BetrayalsUtilities
  profiles?: BetrayalsProfileControls
  milestones?: BetrayalsMilestones
  market?: BetrayalsStoreProps
  onUpgrade?: (product: BetrayalsStoreFocus) => void
  onReplayTutorial?: () => void
}) {
  return utilities.panel ? (
    <UtilityDialog
      utilities={utilities}
      profiles={profiles}
      milestones={milestones}
      market={market}
      onUpgrade={onUpgrade}
      onReplayTutorial={onReplayTutorial}
    />
  ) : null
}
