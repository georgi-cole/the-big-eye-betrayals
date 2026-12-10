import { useEffect, useState } from 'react'
import { isBetrayalsLook, type BetrayalsLookId } from './betrayalsAppearance'
import { SFX_SOUND_CATEGORIES } from '../services/sound/audioSettingsSync'
import type { MusicTrack } from '../services/sound/musicTracks'
import { SoundManager } from '../services/sound/SoundManager'
import type { Phase, RealityPreset, RunOptions } from './run'

const STORAGE_KEY = 'betrayals.preferences.v1'

export { BETRAYALS_PORTRAITS, getBetrayalsPortrait } from './betrayalsAppearance'
type UtilityPanel = 'settings' | 'store' | 'achievements' | 'rules' | 'how-to-play'

type Preferences = {
  musicOn: boolean
  musicVolume: number
  soundOn: boolean
  soundVolume: number
  reducedMotion: boolean
  highContrast: boolean
  tutorialOn: boolean
  roleCinematics: boolean
  lookId: BetrayalsLookId | null
  seasonDramaMode?: boolean
  seasonRealityMode?: RealityPreset
}

type StoredPreferences = Preferences & { tutorialDisabledProfiles: string[] }

const DEFAULT_PREFERENCES: StoredPreferences = {
  musicOn: false,
  musicVolume: 0.45,
  soundOn: true,
  soundVolume: 0.55,
  reducedMotion: false,
  highContrast: false,
  tutorialOn: true,
  tutorialDisabledProfiles: [],
  roleCinematics: true,
  lookId: null,
}

const PHASE_MUSIC = {
  'role-reveal': 'season_start',
  dawn: 'nominations',
  social: 'social',
  immunity: 'competition',
  'after-immunity': 'social',
  safety: 'competition',
  'shield-deals': 'social',
  'round-table': 'nominations',
  'table-reveal': 'nominations_horror',
  cocktail: 'social',
  night: 'nominations_horror',
  'night-resolved': 'nominations_horror',
  'final-challenge': 'competition',
  'final-banishment': 'final_three_week',
  'end-vote': 'final_three_week',
  settled: 'final_modal',
} satisfies Record<Phase, MusicTrack>

function validVolume(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(1, Math.max(0, value))
    : fallback
}

export function isSeasonRealityMode(value: unknown): value is 'off' | 'casual' | 'tv' {
  return value === 'off' || value === 'casual' || value === 'tv'
}

function readPreferences(): StoredPreferences {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    const saved: Partial<StoredPreferences> | null = raw ? JSON.parse(raw) : null
    if (!saved) return DEFAULT_PREFERENCES
    return {
      musicOn: saved.musicOn === true,
      musicVolume: validVolume(saved.musicVolume, DEFAULT_PREFERENCES.musicVolume),
      soundOn: saved.soundOn !== false,
      soundVolume: validVolume(saved.soundVolume, DEFAULT_PREFERENCES.soundVolume),
      reducedMotion: saved.reducedMotion === true,
      highContrast: saved.highContrast === true,
      tutorialOn: saved.tutorialOn !== false,
      tutorialDisabledProfiles: Array.isArray(saved.tutorialDisabledProfiles)
        ? saved.tutorialDisabledProfiles.filter((id) => typeof id === 'string')
        : [],
      roleCinematics: saved.roleCinematics !== false,
      lookId: saved.lookId && isBetrayalsLook(saved.lookId) ? saved.lookId : null,
      seasonDramaMode: saved.seasonDramaMode === true,
      seasonRealityMode: isSeasonRealityMode(saved.seasonRealityMode)
        ? saved.seasonRealityMode
        : undefined,
    }
  } catch {
    return DEFAULT_PREFERENCES
  }
}

export function applyBetrayalsAccessibility(
  preferences: Pick<Preferences, 'reducedMotion' | 'highContrast'> = readPreferences()
) {
  document.body.classList.toggle('reduce-motion', preferences.reducedMotion)
  document.body.classList.toggle('betrayals-high-contrast', preferences.highContrast)
}

export function useBetrayalsUtilities(
  phase?: Phase,
  suspended = false,
  lastSeason?: RunOptions,
  profileId?: string
) {
  const [preferences, setPreferences] = useState(readPreferences)
  const [panel, setPanel] = useState<UtilityPanel | null>(null)
  const track = phase ? PHASE_MUSIC[phase] : 'nominations'
  const { musicOn, musicVolume, soundOn, soundVolume, reducedMotion, highContrast } = preferences
  const seasonOptions: RunOptions = {
    castleRoles: preferences.seasonDramaMode === true,
    realityMode:
      preferences.seasonRealityMode ??
      (isSeasonRealityMode(lastSeason?.realityMode) ? lastSeason.realityMode : 'off'),
  }

  useEffect(() => {
    void SoundManager.init()

    function removeUnlockListeners() {
      document.removeEventListener('click', unlock, true)
      document.removeEventListener('keydown', unlock, true)
    }

    function unlock() {
      removeUnlockListeners()
      SoundManager.unlockFromGesture()
    }

    document.addEventListener('click', unlock, true)
    document.addEventListener('keydown', unlock, true)
    return () => {
      removeUnlockListeners()
      SoundManager.stopAllMusic()
    }
  }, [])

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences))
    } catch {
      // Use the current session's preferences when browser storage is unavailable.
    }
  }, [preferences])

  useEffect(() => {
    applyBetrayalsAccessibility({ reducedMotion, highContrast })
  }, [reducedMotion, highContrast])

  useEffect(() => {
    SoundManager.setMusicVolume(musicVolume)
  }, [musicVolume])

  useEffect(() => {
    SoundManager.setMusicMuted(!musicOn)
  }, [musicOn])

  useEffect(() => {
    void SoundManager.setDesiredMusic(musicOn && !suspended ? track : 'none', 'betrayals')
  }, [musicOn, suspended, track])

  useEffect(() => {
    for (const category of SFX_SOUND_CATEGORIES) {
      SoundManager.setCategoryEnabled(category, soundOn)
      SoundManager.setCategoryVolume(category, soundVolume)
    }
  }, [soundOn, soundVolume])

  function updatePreferences(changes: Partial<Preferences>) {
    const { tutorialOn, ...sharedChanges } = changes
    if (!profileId || tutorialOn === undefined) {
      setPreferences((current) => ({ ...current, ...changes }))
      return
    }
    setPreferences((current) => {
      const otherProfiles = current.tutorialDisabledProfiles.filter((id) => id !== profileId)
      return {
        ...current,
        ...sharedChanges,
        tutorialDisabledProfiles: tutorialOn ? otherProfiles : [...otherProfiles, profileId],
      }
    })
  }

  function toggleMusic() {
    SoundManager.unlockFromGesture()
    setPreferences((current) => ({ ...current, musicOn: !current.musicOn }))
  }

  function playEffect(key: string, volume = 1) {
    if (soundOn) void SoundManager.play(key, { volume })
  }

  return {
    preferences: {
      ...preferences,
      tutorialOn: profileId
        ? !preferences.tutorialDisabledProfiles.includes(profileId)
        : preferences.tutorialOn,
    },
    seasonOptions,
    panel,
    openPanel: setPanel,
    closePanel: () => setPanel(null),
    updatePreferences,
    toggleMusic,
    playEffect,
  }
}

export type BetrayalsUtilities = ReturnType<typeof useBetrayalsUtilities>
