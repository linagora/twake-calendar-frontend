import { configureAuth } from '@linagora/twake-oidc'
import { intentsRedirectUri } from './intentPath'
import { reportLoginRequired } from './loginRequired'

// twake-oidc as the intents page uses it, configured when this module is
// evaluated: first by the entries (index.tsx, callback.tsx), before the app

/** Null without a usable redirect URI: the intents page then says it failed */
export const intentsRedirect = intentsRedirectUri(window.SSO_REDIRECT_URI ?? '')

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
