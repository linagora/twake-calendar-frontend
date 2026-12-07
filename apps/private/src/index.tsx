import React from 'react'
import { createRoot } from 'react-dom/client'
import { Provider } from 'react-redux'
import * as Sentry from '@sentry/react'
import '@linagora/twake-css/dist/utils.css'
import './index.styl'
import App from './App'
import { store } from '@common/app/store'
import { initSentry } from '@common/app/sentry'
import { configureAuth } from '@linagora/twake-oidc'
import { isEmbedPath } from '@common/features/Embed/embeddedCalendar'
import { twakeSpace } from '@common/features/Embed/twakeSpace'

// The entry of the calendar. The intents page (/intents) is another entry of
// the bundler (./intents/index.tsx), so opening the calendar never loads it

initSentry()
configureAuth({
  ssoUrl: window.SSO_BASE_URL ?? '',
  clientId: window.SSO_CLIENT_ID ?? '',
  scope: window.SSO_SCOPE ?? '',
  redirectUri: window.SSO_REDIRECT_URI ?? '',
  postLogoutRedirectUri: window.SSO_POST_LOGOUT_REDIRECT ?? '',
  apiUrl: window.CALENDAR_BASE_URL,
  // TwakeSpace frames the embed routes: their sign in shows no SSO page and
  // leaves no history entry
  framed: () => isEmbedPath(window.location.pathname),
  // Framed, an ended session never navigates the frame: TwakeSpace signs
  // the user in again at the top level and reloads its frames
  onLoginRequired: () => twakeSpace?.notifyLoginRequired()
})

const container = document.getElementById('root')
if (!container) throw new Error('Root element not found')

createRoot(container).render(
  <React.StrictMode>
    <Sentry.ErrorBoundary>
      <Provider store={store}>
        <App />
      </Provider>
    </Sentry.ErrorBoundary>
  </React.StrictMode>
)
