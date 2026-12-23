import {
  completeLogin,
  getPendingReturnTo,
  type LoginResult
} from '@linagora/twake-oidc'
import { isIntentsCallbackPath, parseIntentPath } from './intentPath'
import { intentsRedirect } from './intentsAuth'

// The code of the SSO, exchanged by the entry (index.tsx) as soon as the
// callback document starts: the sign-in needs twake-oidc only, so its
// requests run while the app downloads, instead of after its first render.
let started: {
  /** The intent the login was for, read before completeLogin clears it */
  returnTo: string
  login: Promise<LoginResult | null> | null
} | null = null

/** Starts the exchange of the code, for the pending login of an intent */
export function startCallbackLogin(returnTo: string): void {
  const login = completeLogin()
  // The app awaits it; until then, no unhandled rejection
  login.catch(() => undefined)
  started = { returnTo, login }
}

/**
 * Back from the SSO for an intent: starts the exchange of the code. Another
 * login (of the calendar, a reload) is left to the app, which says the page
 * serves no intent.
 */
export function startPendingCallbackLogin(): void {
  if (intentsRedirect === null) return
  if (!isIntentsCallbackPath(window.location.pathname)) return
  const returnTo = getPendingReturnTo()
  if (returnTo !== null && parseIntentPath(returnTo) !== null) {
    startCallbackLogin(returnTo)
  }
}

/** Where the pending login returns to, whether the entry exchanged it or not */
export function callbackReturnTo(): string | null {
  return started ? started.returnTo : getPendingReturnTo()
}

/**
 * The app cannot be loaded, and its code of the SSO is spent: puts the intent
 * back in the address, so that a reload signs in again for it instead of
 * coming back to a callback that serves nothing.
 */
export function restoreIntentAddress(): void {
  if (started) window.history.replaceState(null, '', started.returnTo)
}

/** The exchange the entry started (once), else a new one */
export function takeCallbackLogin(): Promise<LoginResult | null> {
  const login = started?.login ?? null
  if (started) started.login = null
  return login ?? completeLogin()
}
