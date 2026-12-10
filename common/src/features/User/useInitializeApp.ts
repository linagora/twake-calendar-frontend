import { useAppDispatch, useAppSelector } from '@common/app/hooks'
import { setAppLoading } from '@common/app/loadingSlice'
import {
  getDomainSettings,
  getOpenPaasUserData,
  setUserError
} from '@common/features/User/UserSlice'
import { getAccessToken, startLogin } from '@linagora/twake-oidc'
import { getRetryDelay } from '@linagora/twake-websocket'
import { useEffect, useRef } from 'react'
import { push } from 'redux-first-history'
import { getCalendarsList } from '../Calendars/CalendarSlice'

const SSO_ATTEMPTS = 3
const SSO_RETRY_BACKOFF = { initialDelay: 1000, maxDelay: 5000 }

export const SSO_UNREACHABLE_ERROR = 'TRANSLATION:error.ssoUnreachable'

// Reaching the SSO takes a discovery request: a network blip, or a request the
// browser dropped, is no reason to leave the user on a blank page.
const startLoginWithRetry = async (): Promise<void> => {
  for (let attempt = 0; ; attempt++) {
    try {
      return await startLogin()
    } catch (error) {
      if (attempt + 1 >= SSO_ATTEMPTS) throw error
      console.warn('Reaching the SSO failed, trying again:', error)
      await new Promise(resolve =>
        setTimeout(resolve, getRetryDelay(attempt, SSO_RETRY_BACKOFF))
      )
    }
  }
}

export const useInitializeApp = (): void => {
  const userData = useAppSelector(state => state.user)
  const dispatch = useAppDispatch()
  const hasInitiatedRef = useRef(false)

  useEffect(() => {
    if (hasInitiatedRef.current) return
    const isUserDataNotEmpty =
      userData.userData && Object.keys(userData.userData).length > 0
    if (isUserDataNotEmpty) {
      // The login callback already loaded everything. A later change of the
      // user data -- a timezone or a language picked in the settings -- is no
      // reason to load it all over again: that reload would race the write
      // the change triggered, and its stale answer would undo the pick.
      hasInitiatedRef.current = true
      return
    }
    if (window.location.pathname === '/callback') return
    hasInitiatedRef.current = true

    const initiateLogin = async (): Promise<void> => {
      // Former versions kept the tokens and the user info in sessionStorage
      sessionStorage.removeItem('tokenSet')
      sessionStorage.removeItem('userData')

      // The tokens live in memory only: they are there when the application
      // navigates without reloading, and a reload signs in through the SSO.
      if (getAccessToken() && userData.userData) {
        dispatch(setAppLoading(true))
        try {
          const domainSettings = dispatch(getDomainSettings())
          await dispatch(getOpenPaasUserData())
          await dispatch(getCalendarsList())
          await domainSettings
        } finally {
          dispatch(setAppLoading(false))
        }

        return
      }

      try {
        await startLoginWithRetry()
      } catch (error) {
        console.error('The SSO cannot be reached:', error)
        dispatch(setUserError(SSO_UNREACHABLE_ERROR))
        dispatch(push('/error'))
      }
    }

    void initiateLogin()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userData.userData])
}
