import { createContext, useCallback, useContext } from 'react'
import { ReactReduxContext } from 'react-redux'
import { useI18n, type TranslationParams } from '../../i18n'
import { setLocalization } from '../../store/settingsSlice'
import { betrayalsBg } from './betrayalsBg'
import type { BetrayalsCastNames } from './castNamesBg'

export type BetrayalsLanguage = 'en' | 'bg'

const placeholder = /\{(\w+)\}/g
const normalizeQuotes = (text: string) => text.replaceAll('’', "'")
const escapePattern = (text: string) =>
  text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replaceAll("'", "['’]")
const normalizedCatalog = new Map(
  Object.entries(betrayalsBg).map(([source, message]) => [normalizeQuotes(source), message])
)

export const BetrayalsCastNamesContext = createContext<BetrayalsCastNames | undefined>(undefined)

const nameSlots = new Set([
  'name',
  'guest',
  'target',
  'subject',
  'person',
  'speaker',
  'contact',
  'witness',
  'source',
  'relay',
  'pitch',
  'topic',
  'suspect',
  'selected',
  'winner',
  'loser',
  'voter',
  'accuser',
  'p0',
  'p1',
  'p2',
  'p3',
])

function interpolate(message: string, params: TranslationParams, cast?: BetrayalsCastNames) {
  return message.replace(placeholder, (token, key: string) => {
    const value = params[key]
    return typeof value === 'string' && nameSlots.has(key)
      ? (cast?.byName.get(value) ?? value)
      : String(value ?? token)
  })
}

// Season records keep their original text across language changes. Match the
// authored templates to localize cast names while preserving user-written text.
const narrativeTemplates = [...normalizedCatalog].flatMap(([source, message]) => {
  const slots = [...source.matchAll(placeholder)]
  if (!slots.length || !/[A-Za-z]{2,}/.test(source.replace(placeholder, ''))) return []
  const expression =
    '^' +
    source
      .split(placeholder)
      .map((part, index) => (index % 2 ? '(.+?)' : escapePattern(part)))
      .join('') +
    '$'
  return [{ pattern: new RegExp(expression, 'u'), names: slots.map((slot) => slot[1]), message }]
})

export function translateBetrayals(
  language: BetrayalsLanguage,
  source: string,
  params?: TranslationParams,
  cast?: BetrayalsCastNames
) {
  if (language === 'en') return params ? interpolate(source, params) : source
  const normalized = normalizeQuotes(source)
  const message = normalizedCatalog.get(normalized)
  if (message !== undefined) return params ? interpolate(message, params, cast) : message
  if (params) return interpolate(source, params)
  for (const { pattern, names, message } of narrativeTemplates) {
    const match = pattern.exec(source)
    if (match)
      return interpolate(
        message,
        Object.fromEntries(names.map((name, index) => [name, match[index + 1]])),
        cast
      )
  }
  return source
}

export function useBetrayalsLanguage(activeCast?: BetrayalsCastNames) {
  const { language: locale } = useI18n()
  const inheritedCast = useContext(BetrayalsCastNamesContext)
  const cast = activeCast ?? inheritedCast
  const dispatch = useContext(ReactReduxContext)?.store.dispatch
  const language: BetrayalsLanguage = locale === 'bg-BG' ? 'bg' : 'en'
  const setLanguage = useCallback(
    (next: BetrayalsLanguage) =>
      dispatch?.(setLocalization({ language: next === 'bg' ? 'bg-BG' : 'en-US' })),
    [dispatch]
  )
  const t = useCallback(
    (source: string, params?: TranslationParams) =>
      translateBetrayals(language, source, params, cast),
    [language, cast]
  )
  const castName = useCallback(
    (id: string, fallback: string) =>
      language === 'bg' ? (cast?.byId.get(id) ?? fallback) : fallback,
    [language, cast]
  )
  return { language, setLanguage, t, castName }
}
