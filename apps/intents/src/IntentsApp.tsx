import { TwakeMuiThemeProvider } from '@linagora/twake-mui'
import { LoginRequiredError, startLogin } from '@linagora/twake-oidc'
import { useEffect, useRef, useState } from 'react'
import { useStore } from 'react-redux'
import type { Store } from '@reduxjs/toolkit'
import { HistoryRouter as Router } from 'redux-first-history/rr6'
import { useAppSelector } from '@common/app/hooks'
import { history, type AppDispatch, type RootState } from '@common/app/store'
import {
  Loading,
  LoadingAnimationDelayContext
} from '@common/components/Loading/Loading'
import { getCalendarsList } from '@common/features/Calendars/CalendarSlice'
import { IntentMessageScreen } from '@/features/IntentFrame'
import { callbackReturnTo, takeCallbackLogin } from '@/features/callbackLogin'
import { IntentPage } from '@/features/IntentPage'
import {
  failIntent,
  startIntentService,
  type IntentServiceState
} from '@/features/useIntentService'
import { isIntentsCallbackPath, parseIntentPath } from '@/features/intentPath'
import { ColorSchemeSync } from '@common/features/Settings/ColorSchemeSync'
import {
  getDomainSettings,
  getOpenPaasUserData,
  setTokens,
  setUserData,
  setUserError
} from '@common/features/User/UserSlice'
import { isRejected } from '@reduxjs/toolkit'
import { makeCalendarOverrides } from '@common/theme/makeCalendarOverrides'
import paletteData from '@common/theme/palette.json'
import { AppI18n } from '@common/app/AppI18n'

const themeOptions = makeCalendarOverrides(true)

// The frame is usable in a few hundred milliseconds: its loaders show the
// animation (and load its 1.2 MB runtime) only on a longer wait
const LOADING_ANIMATION_DELAY_MS = 800

/** The page under /intents the browser loaded */
interface IntentsPage {
  /** Null on a path under `/intents` that serves no intent */
  intentId: string | null
  /** The SSO came back to `/intents/callback` for a login of an intent */
  isCallback: boolean
}

// On the callback, the intent is the one the pending login started from:
// none pending (a login of the calendar, a reload), no intent, no code to
// exchange
function readIntentsPage(): IntentsPage {
  const { pathname, search } = window.location
  if (!isIntentsCallbackPath(pathname)) {
    return { intentId: parseIntentPath(pathname + search), isCallback: false }
  }
  const returnTo = callbackReturnTo()
  return {
    intentId: returnTo === null ? null : parseIntentPath(returnTo),
    isCallback: true
  }
}

type Phase = 'callback' | 'ready' | 'login-required' | 'failed'

/** Puts the intent in the address, without a history entry */
function leaveCallback(intentId: string): void {
  window.history.replaceState(null, '', `/intents?intent=${intentId}`)
}

// A service the callback started for an intent the page will not show: its
// client is told, or it would wait for an answer that never comes
async function failStartedService(
  service: Promise<IntentServiceState> | null
): Promise<void> {
  const state = await service
  if (state?.status !== 'ready') return
  failIntent(state.service, new Error('Twake Calendar failed to sign in'))
}

// The code exchanged, the user and their calendars loaded, as the callback
// of the calendar does (CallbackResume): the form opens with them. A thunk
// never rejects: a failed load, a 401 too (twake-oidc does not report it on
// the redirect URI), is kept as the error of the user, which the page reads
// once the service started, to tell the client (IntentPage).
// The service of the intent (the token exchange with the stack, the read of
// the intent, the handshake with the client) needs only the tokens and the
// platform of the user: started at once, it runs while the user and their
// calendars load
async function completeIntentLogin(
  store: Store<RootState>,
  intentId: string
): Promise<Phase> {
  const dispatch = store.dispatch as AppDispatch
  let service: Promise<IntentServiceState> | null = null
  try {
    // Started by the entry while the app downloaded (callbackLogin.ts)
    const data = await takeCallbackLogin()
    if (data === null) return 'ready'
    dispatch(setUserData(data.userinfo))
    dispatch(setTokens(data.tokenSet))
    service = startIntentService(store, intentId)
    // Unreadable domain settings leave the features shown: no error for them
    const domainSettings = dispatch(getDomainSettings())
    const loads = [
      await dispatch(getOpenPaasUserData()),
      await dispatch(getCalendarsList())
    ]
    await domainSettings
    if (loads.some(load => isRejected(load))) {
      dispatch(setUserError('The user or their calendars could not be loaded'))
    }
    return 'ready'
  } catch (error: unknown) {
    void failStartedService(service)
    if (error instanceof LoginRequiredError) return 'login-required'
    console.error('[intents] Login callback failed', error)
    return 'failed'
  }
}

/**
 * On the callback, exchanges the code once (an Effect, as it talks to the
 * SSO; the ref keeps it to once, StrictMode runs Effects twice), then puts
 * the intent back in the address and moves to the next phase.
 */
function useCallbackExchange(
  phase: Phase,
  intentId: string,
  setPhase: (phase: Phase) => void
): void {
  const store = useStore<RootState>()
  const hasRunRef = useRef(false)
  useEffect(() => {
    if (phase !== 'callback' || hasRunRef.current) return
    hasRunRef.current = true
    const exchange = async (): Promise<void> => {
      const next = await completeIntentLogin(store, intentId)
      leaveCallback(intentId)
      setPhase(next)
    }
    void exchange()
  }, [phase, intentId, store, setPhase])
}

/**
 * Not signed in: goes to the SSO once, silently (the `framed` option of
 * twake-oidc, index.tsx), which comes back to /intents/callback. The entry
 * (index.tsx) already does it on a fresh load of an intent, before the app
 * loads: this one is left for a callback that ends without tokens.
 */
function useSilentLogin(
  phase: Phase,
  isSignedIn: boolean,
  setPhase: (phase: Phase) => void
): void {
  const hasRunRef = useRef(false)
  useEffect(() => {
    if (phase !== 'ready' || isSignedIn || hasRunRef.current) return
    hasRunRef.current = true
    const signIn = async (): Promise<void> => {
      try {
        await startLogin()
      } catch (error: unknown) {
        console.error('[intents] The SSO cannot be reached', error)
        setPhase('failed')
      }
    }
    void signIn()
  }, [phase, isSignedIn, setPhase])
}

/**
 * The silent sign-in of the frame (`prompt=none`: a frame never shows the
 * login form of the SSO), then the intent. A session the SSO cannot renew
 * without the user says so in the frame.
 */
function IntentsLogin({
  intentId,
  isCallback,
  hasSignInFailed
}: {
  intentId: string
  isCallback: boolean
  /** The entry could not send the frame to the SSO (index.tsx) */
  hasSignInFailed: boolean
}): JSX.Element {
  const isSignedIn = useAppSelector(state => Boolean(state.user.tokens))
  const [phase, setPhase] = useState<Phase>(() => {
    if (isCallback) return 'callback'
    return hasSignInFailed ? 'failed' : 'ready'
  })
  useCallbackExchange(phase, intentId, setPhase)
  useSilentLogin(phase, isSignedIn, setPhase)

  if (phase === 'login-required') {
    return <IntentMessageScreen message="sessionExpired" />
  }
  if (phase === 'failed') return <IntentMessageScreen message="failed" />
  if (phase === 'callback' || !isSignedIn) return <Loading />
  // The form reads the location (its guard of unsaved changes)
  return (
    <Router history={history}>
      <IntentPage intentId={intentId} />
    </Router>
  )
}

// Why the page cannot serve an intent, or its sign-in then the intent
function IntentsPageContent({
  page,
  canSignIn,
  hasSignInFailed
}: {
  page: IntentsPage
  canSignIn: boolean
  hasSignInFailed: boolean
}): JSX.Element {
  if (page.intentId === null) {
    return <IntentMessageScreen message="unavailable" />
  }
  if (!canSignIn) return <IntentMessageScreen message="failed" />
  return (
    <IntentsLogin
      intentId={page.intentId}
      isCallback={page.isCallback}
      hasSignInFailed={hasSignInFailed}
    />
  )
}

/**
 * The `/intents` page, framed by the app that started a cozy-stack intent
 * (Twake Chat): the calendar's theme and texts, no Twake bar, never the
 * calendar. Every path under `/intents` shows the intent or why it cannot be
 * served. Without a redirect URI to come back to from the SSO (`canSignIn`
 * false, index.tsx), or when the entry could not send the frame to the SSO
 * (`hasSignInFailed`), it says it failed. Rendered by main.tsx, which the
 * entry of the intents page loads, inside the store Provider.
 */
export function IntentsApp({
  canSignIn = true,
  hasSignInFailed = false
}: {
  canSignIn?: boolean
  hasSignInFailed?: boolean
}): JSX.Element {
  const [page] = useState(readIntentsPage)
  return (
    <TwakeMuiThemeProvider palette={paletteData} themeOptions={themeOptions}>
      <ColorSchemeSync />
      <AppI18n>
        <LoadingAnimationDelayContext.Provider
          value={LOADING_ANIMATION_DELAY_MS}
        >
          <IntentsPageContent
            page={page}
            canSignIn={canSignIn}
            hasSignInFailed={hasSignInFailed}
          />
        </LoadingAnimationDelayContext.Provider>
      </AppI18n>
    </TwakeMuiThemeProvider>
  )
}
