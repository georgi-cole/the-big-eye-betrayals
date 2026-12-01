import { useCallback } from 'react'
import { SoundManager, type PlayOptions } from '../../services/sound/SoundManager'

export type ChallengeGame = 'rps' | 'last-light' | 'abyss'
type ChallengeCue = 'lock' | 'reveal' | 'success' | 'loss' | 'draw' | 'roll' | 'link'

const CUES: Record<ChallengeGame, Record<ChallengeCue, string>> = {
  abyss: {
    lock: 'ui:confirm',
    reveal: 'tv:ceremony_impact',
    success: 'tv:winner_reveal',
    loss: 'minigame:risk_wheel_bad',
    draw: 'minigame:gb_new_turn',
    roll: 'minigame:risk_wheel_spin',
    link: 'minigame:risk_wheel_good',
  },
  rps: {
    lock: 'ui:confirm',
    reveal: 'tv:ceremony_impact',
    success: 'minigame:gb_winner',
    loss: 'minigame:gb_death',
    draw: 'minigame:gb_new_turn',
    roll: 'minigame:risk_wheel_spin',
    link: 'minigame:gb_safe_step',
  },
  'last-light': {
    lock: 'ui:confirm',
    reveal: 'minigame:gb_safe_step',
    success: 'tv:winner_reveal',
    loss: 'minigame:cinematic_thunder',
    draw: 'minigame:gb_new_turn',
    roll: 'minigame:risk_wheel_spin',
    link: 'minigame:risk_wheel_good',
  },
}

export function useChallengeAudio(
  game: ChallengeGame
): (cue: ChallengeCue, options?: Pick<PlayOptions, 'durationMs' | 'signal'>) => void {
  return useCallback(
    (cue: ChallengeCue, options?: Pick<PlayOptions, 'durationMs' | 'signal'>) => {
      SoundManager.play(CUES[game][cue], {
        volume: cue === 'lock' ? 0.34 : 0.46,
        ...options,
      })
    },
    [game]
  )
}
