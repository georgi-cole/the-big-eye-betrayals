// MODULE: src/components/MinigameRules/MinigameRules.tsx
// Shared rules modal shown before play and available again as an in-game reference.

import type { ReactNode } from 'react'
import type { TranslationKey, TranslationParams } from '../../i18n/messages'
import { useI18n } from '../../i18n/I18nContext'
import { getGame as getCanonicalGame, type GameRegistryEntry } from '../../minigames/registryBase'
import './MinigameRules.css'

interface Props {
  game: GameRegistryEntry
  /** Called when the player starts or returns to the competition. */
  onConfirm: () => void
  /** Optional debug-only rules bypass. */
  onSkip?: () => void
  /** Custom primary-action label for intro/reference contexts. */
  confirmLabel?: string
  /** Reference mode is used when the player reopens rules during a competition. */
  mode?: 'intro' | 'reference'
  /** Use a native modal when the season board stays mounted behind the rules. */
  modal?: boolean
  prize?: ReactNode
  showMetadata?: boolean
  localize?: (source: string, params?: TranslationParams) => string
}

interface LocalizedRegistryMetadata {
  descriptionKey?: TranslationKey
  instructionKeys?: TranslationKey[]
}

const CATEGORY_EMOJI: Record<string, string> = {
  arcade: '🕹️',
  endurance: '💪',
  logic: '🧠',
  trivia: '❓',
}

function localizeEnglish(source: string, params?: TranslationParams): string {
  return params
    ? source.replace(/\{(\w+)\}/g, (placeholder, key: string) => String(params[key] ?? placeholder))
    : source
}

function formatTime(ms: number, localize: NonNullable<Props['localize']>): string {
  if (ms === 0) return localize('No limit')
  const s = Math.round(ms / 1000)
  const seconds = s % 60 ? localize('{count}s', { count: s % 60 }) : ''
  if (s < 60) return localize('{count}s', { count: s })
  const minutes = localize('{count}m', { count: Math.floor(s / 60) })
  return [minutes, seconds].filter(Boolean).join(' ')
}

function openRulesDialog(element: HTMLDialogElement | HTMLDivElement | null) {
  if (element instanceof HTMLDialogElement) {
    element.showModal()
    return () => element.close()
  }
}

export default function MinigameRules({
  game,
  onConfirm,
  onSkip,
  confirmLabel,
  mode = 'intro',
  modal = false,
  prize,
  showMetadata = true,
  localize = localizeEnglish,
}: Props) {
  const { t } = useI18n()
  // Silent Saboteur has a persistent hidden role; never render an older
  // remote briefing that describes a new saboteur every round.
  const resolvedGame = game.key === 'silentSaboteur' ? getCanonicalGame('silentSaboteur')! : game
  const localizedGame = resolvedGame as GameRegistryEntry & LocalizedRegistryMetadata
  const description = localizedGame.descriptionKey
    ? t(localizedGame.descriptionKey)
    : resolvedGame.description
  const instructions = localizedGame.instructionKeys
    ? localizedGame.instructionKeys.map((key) => t(key))
    : resolvedGame.instructions
  const emoji = CATEGORY_EMOJI[resolvedGame.category] ?? '🎮'
  const isReference = mode === 'reference'
  const Overlay = modal ? 'dialog' : 'div'
  // i18n-ignore: Pre-existing shared rules-modal fallback; Fit Me In supplies translated game copy through catalogue keys.
  const primaryLabel =
    confirmLabel ?? localize(isReference ? 'Return to game' : 'Start competition')

  return (
    <Overlay
      ref={modal ? openRulesDialog : undefined}
      className="minigame-rules-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={localize('{game} rules', { game: localize(resolvedGame.title) })}
      onCancel={
        modal
          ? (event) => {
              event.preventDefault()
              onConfirm()
            }
          : undefined
      }
    >
      <div
        className={`minigame-rules-modal ${isReference ? 'minigame-rules-modal--reference' : ''} ${
          resolvedGame.key === 'gatesOfTheEye' ? 'minigame-rules-modal--obsidian' : ''
        }`}
      >
        <p className="minigame-rules-kicker">
          {localize(isReference ? 'Quick reference' : 'Competition briefing')}
        </p>
        <h2 className="minigame-rules-title">
          {emoji} {localize(resolvedGame.title)}
        </h2>
        <div className={prize ? 'minigame-rules-body' : 'minigame-rules-body--ordinary'}>
          <p className="minigame-rules-description">{localize(description)}</p>

          {!isReference && showMetadata && (
            <div className="minigame-rules-meta">
              {resolvedGame.key !== 'tetris' && (
                <span>⏱ {formatTime(resolvedGame.timeLimitMs, localize)}</span>
              )}
              <span>📊 {localize(resolvedGame.metricLabel)}</span>
              <span>🏷️ {localize(resolvedGame.category)}</span>
            </div>
          )}

          <p className="minigame-rules-section-title">{localize('How to Play')}</p>
          <ul className="minigame-rules-list">
            {instructions.map((instruction, index) => (
              <li key={index}>{localize(instruction)}</li>
            ))}
          </ul>
          {prize}
        </div>

        <div className="minigame-rules-actions">
          <button className="minigame-rules-btn-start" onClick={onConfirm} autoFocus>
            {primaryLabel}
          </button>
          {onSkip && (
            <button className="minigame-rules-btn-skip" data-skip-button onClick={onSkip}>
              {localize('Skip rules')}
            </button>
          )}
        </div>
      </div>
    </Overlay>
  )
}
