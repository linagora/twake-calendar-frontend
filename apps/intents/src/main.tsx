import React from 'react'
import { createRoot } from 'react-dom/client'
import { Provider } from 'react-redux'
import * as Sentry from '@sentry/react'
import '@linagora/twake-css/dist/utils.css'
import './index.styl'
import { IntentsApp } from './IntentsApp'
import { store } from '@common/app/store'
import { initSentry } from '@common/app/sentry'

/** What the entry (index.tsx) knows before the app loads */
export interface IntentsAppOptions {
  /** There is a redirect URI to come back to from the SSO */
  canSignIn: boolean
  /** The entry could not send the frame to the SSO */
  hasSignInFailed?: boolean
}

/**
 * The intents app, loaded by the entry once it knows the page has to show
 * something: on the callback of the SSO, on a path that serves no intent, or
 * when the SSO cannot be reached.
 */
export function renderIntentsApp({
  canSignIn,
  hasSignInFailed = false
}: IntentsAppOptions): void {
  initSentry()
  const container = document.getElementById('root')
  if (!container) throw new Error('Root element not found')

  createRoot(container).render(
    <React.StrictMode>
      <Sentry.ErrorBoundary>
        <Provider store={store}>
          <IntentsApp canSignIn={canSignIn} hasSignInFailed={hasSignInFailed} />
        </Provider>
      </Sentry.ErrorBoundary>
    </React.StrictMode>
  )
}
