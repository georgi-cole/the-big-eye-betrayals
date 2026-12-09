import StoreProductIcon from '../components/StoreProductModal/StoreProductIcon'
import { REALITY_MODE_PRESETS } from '../modes/realityMode'
import { isSeasonRealityMode, type BetrayalsUtilities } from './betrayalsPreferences'
import { useBetrayalsCommerce } from './commerce/useBetrayalsCommerce'
import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'

type SeasonFeature = 'dramaMode' | 'realityMode'

function PreferenceSwitch({
  name,
  checked,
  onToggle,
}: {
  name: string
  checked: boolean
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className="betrayals-preference-switch"
      onClick={onToggle}
    >
      {name}
      <span aria-hidden="true" />
    </button>
  )
}

function LockedMode({
  name,
  actionLabel,
  onOpen,
}: {
  name: string
  actionLabel: string
  onOpen: () => void
}) {
  return (
    <button
      type="button"
      className="betrayals-preference-mode"
      aria-label={actionLabel}
      onClick={onOpen}
    >
      {name}
      <span aria-hidden="true">
        <StoreProductIcon name="vip" />
        VIP
      </span>
    </button>
  )
}

function VolumeControl({
  name,
  value,
  disabled,
  onChange,
}: {
  name: string
  value: number
  disabled: boolean
  onChange: (volume: number) => void
}) {
  const percent = Math.round(value * 100)
  return (
    <label className="betrayals-preference-volume">
      <span>{name}</span>
      <input
        type="range"
        min={0}
        max={100}
        value={percent}
        disabled={disabled}
        onChange={(event) => onChange(event.currentTarget.valueAsNumber / 100)}
      />
      <span aria-hidden="true">{percent}%</span>
    </label>
  )
}

export default function BetrayalsSettings({
  utilities,
  openAdvertisingPrivacy,
  onUpgrade,
}: {
  utilities: BetrayalsUtilities
  openAdvertisingPrivacy?: () => void
  onUpgrade: (product: SeasonFeature) => void
}) {
  const { preferences, seasonOptions, toggleMusic, updatePreferences } = utilities
  const commerce = useBetrayalsCommerce()
  const { language, setLanguage, t } = useBetrayalsLanguage()

  return (
    <div className="betrayals-preferences">
      <div className="betrayals-preference-group">
        <label className="betrayals-preference-select">
          <span>{t('Language')}</span>
          <select
            aria-label={t('Language')}
            value={language}
            onChange={({ currentTarget }) =>
              setLanguage(currentTarget.value === 'bg' ? 'bg' : 'en')
            }
          >
            <option value="en" lang="en">
              English
            </option>
            <option value="bg" lang="bg">
              Български
            </option>
          </select>
        </label>
      </div>
      <div className="betrayals-preference-group">
        <PreferenceSwitch name={t('Music')} checked={preferences.musicOn} onToggle={toggleMusic} />
        <VolumeControl
          name={t('Music volume')}
          value={preferences.musicVolume}
          disabled={!preferences.musicOn}
          onChange={(musicVolume) => updatePreferences({ musicVolume })}
        />
      </div>
      <div className="betrayals-preference-group">
        <PreferenceSwitch
          name={t('Sound effects')}
          checked={preferences.soundOn}
          onToggle={() => updatePreferences({ soundOn: !preferences.soundOn })}
        />
        <VolumeControl
          name={t('Effects volume')}
          value={preferences.soundVolume}
          disabled={!preferences.soundOn}
          onChange={(soundVolume) => updatePreferences({ soundVolume })}
        />
      </div>
      <section className="betrayals-preference-group betrayals-preference-season">
        <h3>{t('Next season')}</h3>
        {commerce.dramaMode ? (
          <PreferenceSwitch
            name={t('Drama Mode')}
            checked={seasonOptions.castleRoles === true}
            onToggle={() => updatePreferences({ seasonDramaMode: !seasonOptions.castleRoles })}
          />
        ) : (
          <LockedMode
            name={t('Drama Mode')}
            actionLabel={t('Explore Drama Mode in the Store')}
            onOpen={() => onUpgrade('dramaMode')}
          />
        )}
        {commerce.realityMode ? (
          <label className="betrayals-preference-select">
            <span>{t('Reality Mode')}</span>
            <select
              value={seasonOptions.realityMode}
              onChange={({ currentTarget: { value } }) => {
                if (isSeasonRealityMode(value)) updatePreferences({ seasonRealityMode: value })
              }}
            >
              <option value="off">{t('Off')}</option>
              {REALITY_MODE_PRESETS.filter(({ minimumAge }) => minimumAge === undefined).map(
                ({ value, label }) => (
                  <option key={value} value={value}>
                    {t(label)}
                  </option>
                )
              )}
            </select>
          </label>
        ) : (
          <LockedMode
            name={t('Reality Mode')}
            actionLabel={t('Explore Reality Mode in the Store')}
            onOpen={() => onUpgrade('realityMode')}
          />
        )}
      </section>
      {commerce.dramaMode && (
        <div className="betrayals-preference-group">
          <PreferenceSwitch
            name={t('Role cinematics')}
            checked={preferences.roleCinematics}
            onToggle={() => updatePreferences({ roleCinematics: !preferences.roleCinematics })}
          />
          <small>{t('Download role scenes as you play.')}</small>
        </div>
      )}
      <div className="betrayals-preference-group">
        <PreferenceSwitch
          name={t('Season tutorial')}
          checked={preferences.tutorialOn}
          onToggle={() => updatePreferences({ tutorialOn: !preferences.tutorialOn })}
        />
        <small>{t('Show spotlights the first time you reach each part of the season.')}</small>
      </div>
      <section className="betrayals-preference-group betrayals-preference-season">
        <h3>{t('Accessibility')}</h3>
        <PreferenceSwitch
          name={t('Reduce motion')}
          checked={preferences.reducedMotion}
          onToggle={() => updatePreferences({ reducedMotion: !preferences.reducedMotion })}
        />
        <small>{t('Skip longer animations and show results sooner.')}</small>
        <PreferenceSwitch
          name={t('High contrast')}
          checked={preferences.highContrast}
          onToggle={() => updatePreferences({ highContrast: !preferences.highContrast })}
        />
        <small>{t('Make controls and secondary text easier to see.')}</small>
      </section>
      {openAdvertisingPrivacy && (
        <div className="betrayals-preference-group">
          <button
            type="button"
            className="betrayals-preference-privacy"
            onClick={openAdvertisingPrivacy}
          >
            {t('Advertising privacy')} <span aria-hidden="true">›</span>
          </button>
        </div>
      )}
    </div>
  )
}
