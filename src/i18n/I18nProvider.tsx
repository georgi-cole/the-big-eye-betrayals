import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { FEATURE_LOCALIZATION_SETTINGS } from '../config/featureFlags'
import { useAppSelector } from '../store/hooks'
import { selectLanguagePreference } from '../store/settingsSlice'
import { I18nContext, type I18nContextValue } from './I18nContext'
import {
  getSystemLanguageTags,
  resolveLanguagePreference,
  resolveSystemLanguage,
  type LanguagePreference,
} from './languages'
import { translate, type TranslationKey, type TranslationParams } from './messages'

function readSystemLanguageTags(): readonly string[] {
  return [...getSystemLanguageTags()]
}

export function I18nProvider({
  children,
  betrayals = false,
}: {
  children: ReactNode
  betrayals?: boolean
}) {
  const storedPreference = useAppSelector(selectLanguagePreference)
  const preference: LanguagePreference =
    FEATURE_LOCALIZATION_SETTINGS || betrayals ? storedPreference : 'en-US'
  const [systemLanguageTags, setSystemLanguageTags] =
    useState<readonly string[]>(readSystemLanguageTags)

  useEffect(() => {
    if (typeof window === 'undefined') return

    const handleLanguageChange = () => setSystemLanguageTags(readSystemLanguageTags())
    window.addEventListener('languagechange', handleLanguageChange)
    return () => window.removeEventListener('languagechange', handleLanguageChange)
  }, [])

  const systemLanguage = useMemo(
    () => resolveSystemLanguage(systemLanguageTags),
    [systemLanguageTags]
  )
  const language = useMemo(() => {
    const resolvedLanguage = resolveLanguagePreference(preference, systemLanguageTags)
    return betrayals && resolvedLanguage !== 'bg-BG' ? 'en-US' : resolvedLanguage
  }, [betrayals, preference, systemLanguageTags])

  useEffect(() => {
    if (typeof document === 'undefined') return
    document.documentElement.lang = language
    document.documentElement.dir = 'ltr'
    document.documentElement.dataset.language = language
    document.documentElement.dataset.languagePreference = preference
    if (betrayals) {
      document.title = language === 'bg-BG' ? 'The Big Eye: Предателства' : 'The Big Eye: Betrayals'
    }
  }, [betrayals, language, preference])

  const t = useCallback(
    (key: TranslationKey, params?: TranslationParams) => translate(language, key, params),
    [language]
  )
  const formatNumber = useCallback(
    (value: number, options?: Intl.NumberFormatOptions) =>
      new Intl.NumberFormat(language, options).format(value),
    [language]
  )
  const formatDate = useCallback(
    (value: Date | number, options?: Intl.DateTimeFormatOptions) =>
      new Intl.DateTimeFormat(language, options).format(value),
    [language]
  )

  const contextValue = useMemo<I18nContextValue>(
    () => ({ preference, language, systemLanguage, t, formatNumber, formatDate }),
    [preference, language, systemLanguage, t, formatNumber, formatDate]
  )

  return <I18nContext.Provider value={contextValue}>{children}</I18nContext.Provider>
}
