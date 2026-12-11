import { useAppSelector } from '@common/app/hooks'
import { selectPlatformURL } from '@common/app/selectors/selectPlatformURL'
import { ensureSdkSignedIn } from '@common/utils/sdkSession'
import type { Sdk } from '@linagora/twake-sdk'
import { useEffect, useState } from 'react'
import { hasMailComposeIntent } from './mailComposeIntent'

async function fetchMailComposeSdk(
  platformURL: string,
  idToken: string
): Promise<Sdk | null> {
  const sdk = await ensureSdkSignedIn(platformURL, idToken)
  const apps = await sdk.getAllApps()
  return hasMailComposeIntent(apps) ? sdk : null
}

/**
 * The SDK of the platform when an installed app serves the composer intent,
 * null otherwise. Read once signed in, so that a click opens the composer, or
 * the new tab, at once: a tab opened after an await may be blocked.
 */
export function useMailComposeAvailability(): Sdk | null {
  const platformURL = useAppSelector(selectPlatformURL)
  const idToken = useAppSelector(state => state.user.tokens?.id_token)
  const [sdk, setSdk] = useState<Sdk | null>(null)

  useEffect(() => {
    setSdk(null)
    if (!platformURL || !idToken) return
    let isActive = true
    const check = async (): Promise<void> => {
      try {
        const found = await fetchMailComposeSdk(platformURL, idToken)
        if (isActive) setSdk(found)
      } catch (error) {
        // A refused sign-in or app list leaves the new tab
        console.error('Could not look for the composer of Twake Mail:', error)
      }
    }
    void check()
    return (): void => {
      isActive = false
    }
  }, [platformURL, idToken])

  return sdk
}
