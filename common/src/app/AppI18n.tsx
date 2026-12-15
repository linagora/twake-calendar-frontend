import { useEffect, type ReactNode } from 'react'
import { useAppSelector } from '@common/app/hooks'
import { AVAILABLE_LANGUAGES } from '@common/features/Settings/constants'
import { useDocumentLanguage } from '@common/hooks/useDocumentLanguage'
import {
  enGB,
  fr as frLocale,
  es as esLocale,
  de as deLocale,
  it as itLocale,
  ru as ruLocale,
  vi as viLocale
} from 'date-fns/locale'

import I18n from 'twake-i18n'
import en from '@common/locales/en.json'
import fr from '@common/locales/fr.json'
import es from '@common/locales/es.json'
import de from '@common/locales/de.json'
import it from '@common/locales/it.json'
import ru from '@common/locales/ru.json'
import vi from '@common/locales/vi.json'

const locale = { en, fr, es, de, it, ru, vi }
const dateLocales = {
  en: enGB,
  fr: frLocale,
  es: esLocale,
  de: deLocale,
  it: itLocale,
  ru: ruLocale,
  vi: viLocale
}

const SUPPORTED_LANGUAGES = AVAILABLE_LANGUAGES.map(lang => lang.code)
type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number]

const isValidLanguage = (
  lang: string | null | undefined
): lang is SupportedLanguage => {
  return !!lang && SUPPORTED_LANGUAGES.includes(lang as SupportedLanguage)
}

/**
 * Only feeds the page shown when the calendar cannot load: a browser refusing
 * the write (storage full or disabled) must not take the calendar down.
 */
const keepLanguageInBrowser = (lang: SupportedLanguage): void => {
  try {
    localStorage.setItem('lang', lang)
  } catch (error) {
    console.error('Failed to keep the language of the account:', error)
  }
}

/**
 * The texts of the calendar in the language of the user: the one of their
 * account, of the settings, the one kept in the browser, the default of the
 * deployment, else English. Also sets the language of the document, and keeps
 * the language of the account in the browser, so that the page shown when the
 * calendar cannot load (public/index.html) is in that language. Used by the
 * calendar (apps/private) and the intents page (apps/intents).
 */
export function AppI18n({ children }: { children: ReactNode }): JSX.Element {
  const userLanguage = useAppSelector(state => state.user.coreConfig.language)
  const settingsLanguage = useAppSelector(state => state.settings.language)
  const savedLang = localStorage.getItem('lang')
  const defaultLang = window.LANG

  const lang =
    [userLanguage, settingsLanguage, savedLang, defaultLang].find(
      l => !!l && isValidLanguage(l)
    ) || 'en'

  useDocumentLanguage(lang)
  useEffect(() => {
    if (isValidLanguage(userLanguage)) {
      keepLanguageInBrowser(userLanguage)
    }
  }, [userLanguage])

  return (
    <I18n
      dictRequire={(lang: keyof typeof locale) => locale[lang]}
      lang={lang}
      locales={dateLocales}
      overrides={window.I18N_OVERRIDES}
    >
      {children}
    </I18n>
  )
}
