import {
  completeLogin,
  getPendingReturnTo,
  type LoginResult
} from '@linagora/twake-oidc'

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

/** Where the pending login returns to, whether the entry exchanged it or not */
export function callbackReturnTo(): string | null {
  return started ? started.returnTo : getPendingReturnTo()
}

/** The exchange the entry started (once), else a new one */
export function takeCallbackLogin(): Promise<LoginResult | null> {
  const login = started?.login ?? null
  if (started) started.login = null
  return login ?? completeLogin()
}
