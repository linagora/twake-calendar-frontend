import type { JSX } from 'react'
import * as Sentry from '@sentry/react'
import { TwakeMuiThemeProvider } from '@linagora/twake-mui'
import { Suspense, useState } from 'react'
import { Route, Routes } from 'react-router'
import { HistoryRouter as Router } from 'redux-first-history/rr6'
import { history } from '@common/app/store'
import { Error as ErrorPage } from '@common/components/Error/Error'
import { DebugModeToggle } from '@common/components/Debug/DebugModeToggle'
import { makeCalendarOverrides } from '@common/theme/makeCalendarOverrides'
import paletteData from '@common/theme/palette.json'
import { ErrorBoundary } from 'react-error-boundary'
import { Loading } from '@common/components/Loading/Loading'
import { useDocumentLanguage } from '@common/hooks/useDocumentLanguage'
import { PublicLayout } from './components/PublicLayout'
import { EventPreviewPage } from './features/EventPreview/EventPreviewPage'
import { SharedEventPreviewPage } from './features/EventPreview/SharedEventPreviewPage'
import { BookingPage } from './features/booking/BookingPage'
import { BookedEventPreviewPage } from './components/EventPreview/BookedEventPreview'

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
import {
  PublicLanguageContext,
  getDefaultLanguage,
  SupportedLanguage
} from './context/PublicLanguageContext'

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

export default function App(): JSX.Element {
  const [lang, setLang] = useState<SupportedLanguage>(getDefaultLanguage)
  useDocumentLanguage(lang)

  const handleLanguageChange = (newLang: SupportedLanguage): void => {
    localStorage.setItem('lang', newLang)
    setLang(newLang)
  }

  return (
    <TwakeMuiThemeProvider
      palette={paletteData}
      themeOptions={{
        ...makeCalendarOverrides()
      }}
    >
      <I18n
        dictRequire={(lang: keyof typeof locale) => locale[lang]}
        lang={lang}
        locales={dateLocales}
        overrides={window.I18N_OVERRIDES}
      >
        <PublicLanguageContext.Provider
          value={{
            currentLanguage: lang,
            setCurrentLanguage: handleLanguageChange
          }}
        >
          <ErrorBoundary
            FallbackComponent={({ error }) => (
              <ErrorPage
                isCrashFallback
                errorBoundaryMessage={error as Error}
              />
            )}
            onError={(error, errorInfo) => {
              Sentry.captureException(error, {
                contexts: {
                  react: {
                    componentStack: errorInfo.componentStack
                  }
                }
              })
            }}
          >
            <Suspense fallback={<Loading />}>
              <Router history={history}>
                <Routes>
                  <Route
                    path="/excal"
                    element={
                      <PublicLayout>
                        <EventPreviewPage />
                      </PublicLayout>
                    }
                  />
                  <Route
                    path="/sharedEvents"
                    element={
                      <PublicLayout>
                        <SharedEventPreviewPage />
                      </PublicLayout>
                    }
                  />
                  <Route
                    path="/booking/confirmed/:bookingConfirmationToken"
                    element={
                      <PublicLayout>
                        <BookedEventPreviewPage />
                      </PublicLayout>
                    }
                  />
                  <Route
                    path="/booking/:bookingLinkPublicId"
                    element={
                      <PublicLayout>
                        <BookingPage />
                      </PublicLayout>
                    }
                  />
                </Routes>
              </Router>
              <DebugModeToggle />
            </Suspense>
          </ErrorBoundary>
        </PublicLanguageContext.Provider>
      </I18n>
    </TwakeMuiThemeProvider>
  )
}
