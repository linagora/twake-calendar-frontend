import { startLogin } from '@linagora/twake-oidc'
import { isIntentsCallbackPath, parseIntentPath } from '@/features/intentPath'
import {
  restoreIntentAddress,
  startPendingCallbackLogin
} from '@/features/callbackLogin'
import { intentsRedirect } from '@/features/intentsAuth'
import type { IntentsAppOptions } from './main'

// The entry of the intents page, its own app (apps/intents): nginx serves it
// for /intents and every path under it (callback.html for its callback), so the
// intents page never loads the calendar and the calendar (apps/private) never
// loads the intents page. Another app of the Workplace (Twake Chat) frames it
// for a cozy-stack intent.
//
// It holds only what the sign-in needs: a new document is never signed in, so
// on `/intents?intent=<id>` the frame goes to the SSO at once, before a single
// module of the app is evaluated. The app (main.tsx) boots here only to say
// why the page cannot serve the intent.

// Not prefetched: the frame leaves for the SSO at once, which would cut the
// downloads short, and the browser would then download them again in full.
// The page of the callback (callback.tsx) lists the app instead
const loadApp = (): Promise<typeof import('./main')> => import('./main')

// A chunk lost on a flaky network is asked for once more before the page
// gives up (it then stays empty: nothing of the app, its texts included, is
// there to say it); a reload then starts the intent again
const renderApp = async (options: IntentsAppOptions): Promise<void> => {
  let app: typeof import('./main')
  try {
    app = await loadApp().catch(loadApp)
  } catch (error: unknown) {
    console.error('[intents] The app cannot be loaded', error)
    restoreIntentAddress()
    return
  }
  app.renderIntentsApp(options)
}

// An intent to serve, and a callback to come back to: the frame signs in
// silently (the `framed` option of intentsAuth.ts), the SSO comes back to
// /intents/callback
const { pathname, search } = window.location
const mustSignIn =
  intentsRedirect !== null &&
  !isIntentsCallbackPath(pathname) &&
  parseIntentPath(pathname + search) !== null

// On the callback (callback.html, or this page on a server that does not route
// it there): the code is exchanged while the app downloads
startPendingCallbackLogin()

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
