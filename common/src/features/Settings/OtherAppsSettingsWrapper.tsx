import { useEffect, useState, type JSX } from 'react'

import { useAppSelector } from '@common/app/hooks'
import { selectPlatformURL } from '@common/app/selectors/selectPlatformURL'
import { ensureSdkSignedIn } from '@common/utils/sdkSession'

import { fetchAppAccountsCreationURL } from './helpers'
import OtherAppsSettings from './OtherAppsSettings'

interface OtherAppsSettingsWrapperProps {
  maxWidth: string | number
}

const OtherAppsSettingsWrapper = ({
  maxWidth
}: OtherAppsSettingsWrapperProps): JSX.Element | null => {
  const platformURL = useAppSelector(selectPlatformURL)
  const idToken = useAppSelector(state => state.user.tokens?.id_token)
  const [creationURL, setCreationURL] = useState<string | null>(null)

  useEffect(() => {
    if (!platformURL || !idToken) return
    let isCancelled = false

    const loadCreationURL = async (): Promise<void> => {
      try {
        const sdk = await ensureSdkSignedIn(platformURL, idToken)
        const url = await fetchAppAccountsCreationURL(sdk)
        if (!isCancelled) setCreationURL(url)
      } catch (error: unknown) {
        console.error('Failed to load the application accounts:', error)
      }
    }

    void loadCreationURL()
    return (): void => {
      isCancelled = true
    }
  }, [platformURL, idToken])

  if (creationURL === null) return null

  return (
    <OtherAppsSettings
      creationURL={creationURL}
      davURL={window.DAV_BASE_URL || null}
      maxWidth={maxWidth}
    />
  )
}

export default OtherAppsSettingsWrapper
