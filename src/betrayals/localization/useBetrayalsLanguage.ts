import { useCallback, useContext } from 'react'
import { ReactReduxContext } from 'react-redux'
import { useI18n, type TranslationParams } from '../../i18n'
import { setLocalization } from '../../store/settingsSlice'
import { betrayalsBg } from './betrayalsBg'

export type BetrayalsLanguage = 'en' | 'bg'

const placeholder = /\{(\w+)\}/g
const normalizeQuotes = (text: string) => text.replaceAll('’', "'")
const escapePattern = (text: string) =>
  text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replaceAll("'", "['’]")
const normalizedCatalog = new Map(
  Object.entries(betrayalsBg).map(([source, message]) => [normalizeQuotes(source), message])
)

function interpolate(message: string, params: TranslationParams) {
  return message.replace(placeholder, (token, key: string) => String(params[key] ?? token))
}

// Season records keep their original text across language changes. Match the
// authored templates at display time so participant names stay intact.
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
  params?: TranslationParams
) {
  if (language === 'en') return params ? interpolate(source, params) : source
  const normalized = normalizeQuotes(source)
  const message = normalizedCatalog.get(normalized)
  if (message !== undefined) return params ? interpolate(message, params) : message
  if (params) return interpolate(source, params)
  for (const { pattern, names, message } of narrativeTemplates) {
    const match = pattern.exec(source)
    if (match)
      return interpolate(
        message,
        Object.fromEntries(names.map((name, index) => [name, match[index + 1]]))
      )
  }
  return source
}

export function useBetrayalsLanguage() {
  const { language: locale } = useI18n()
  const dispatch = useContext(ReactReduxContext)?.store.dispatch
  const language: BetrayalsLanguage = locale === 'bg-BG' ? 'bg' : 'en'
  const setLanguage = useCallback(
    (next: BetrayalsLanguage) =>
      dispatch?.(setLocalization({ language: next === 'bg' ? 'bg-BG' : 'en-US' })),
    [dispatch]
  )
  const t = useCallback(
    (source: string, params?: TranslationParams) => translateBetrayals(language, source, params),
    [language]
  )
  return { language, setLanguage, t }
}
