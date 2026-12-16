import {
  configureAuth,
  getPendingReturnTo,
  startLogin
} from '@linagora/twake-oidc'
import {
  intentsRedirectUri,
  isIntentsCallbackPath,
  parseIntentPath
} from '@/features/intentPath'
import { startCallbackLogin } from '@/features/callbackLogin'
import { reportLoginRequired } from '@/features/loginRequired'
import type { IntentsAppOptions } from './main'

// The entry of the intents page, its own app (apps/intents): nginx serves it
// for /intents and every path under it, so the intents page never loads the
// calendar and the calendar (apps/private) never loads the intents page.
// Another app of the Workplace (Twake Chat) frames it for a cozy-stack intent.
//
// It holds only what the sign-in needs: a new document is never signed in, so
// on `/intents?intent=<id>` the frame goes to the SSO at once, before a single
// module of the app is evaluated, and the app (main.tsx) boots only on the
// callback (or to say why the page cannot serve the intent).

// Null without a usable redirect URI: the intents page then says it failed
const intentsRedirect = intentsRedirectUri(window.SSO_REDIRECT_URI ?? '')

configureAuth({
  ssoUrl: window.SSO_BASE_URL ?? '',
  clientId: window.SSO_CLIENT_ID ?? '',
  scope: window.SSO_SCOPE ?? '',
  // The intents page has its own callback, which any page may frame, unlike
  // the callback of the calendar
  redirectUri: intentsRedirect ?? '',
  postLogoutRedirectUri: window.SSO_POST_LOGOUT_REDIRECT ?? '',
  apiUrl: window.CALENDAR_BASE_URL,
  // Framed by another app: its sign in shows no SSO page and leaves no
  // history entry
  framed: () => true,
  // Framed, an ended session never navigates the frame: the page tells its
  // client
  onLoginRequired: reportLoginRequired
})

// Not prefetched: the frame leaves for the SSO at once, which would cut the
// downloads short, and the browser would then download them again in full
const loadApp = (): Promise<typeof import('./main')> => import('./main')

// A chunk lost on a flaky network is asked for once more before the page
// gives up (it then stays empty: nothing of the app, its texts included, is
// there to say it)
const renderApp = async (options: IntentsAppOptions): Promise<void> => {
  let app: typeof import('./main')
  try {
    app = await loadApp().catch(loadApp)
  } catch (error: unknown) {
    console.error('[intents] The app cannot be loaded', error)
    return
  }
  app.renderIntentsApp(options)
}

// An intent to serve, and a callback to come back to: the frame signs in
// silently (the `framed` option above), the SSO comes back to
// /intents/callback
const { pathname, search } = window.location
const mustSignIn =
  intentsRedirect !== null &&
  !isIntentsCallbackPath(pathname) &&
  parseIntentPath(pathname + search) !== null

// Back from the SSO for an intent: the code is exchanged at once, while the
// app downloads (callbackLogin.ts). Another login (of the calendar, a reload)
// is left to the app, which says the page serves no intent
if (intentsRedirect !== null && isIntentsCallbackPath(pathname)) {
  const returnTo = getPendingReturnTo()
  if (returnTo !== null && parseIntentPath(returnTo) !== null) {
    startCallbackLogin(returnTo)
  }
}

async function signIn(): Promise<void> {
  try {
    await startLogin()
  } catch (error: unknown) {
    console.error('[intents] The SSO cannot be reached', error)
    await renderApp({ canSignIn: true, hasSignInFailed: true })
  }
}

/** Settles once the frame left for the SSO, or the app is rendered */
export const started: Promise<void> = mustSignIn
  ? signIn()
  : renderApp({ canSignIn: intentsRedirect !== null })
