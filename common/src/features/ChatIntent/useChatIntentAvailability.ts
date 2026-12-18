import { useAppSelector } from '@common/app/hooks'
import { selectPlatformURL } from '@common/app/selectors/selectPlatformURL'
import { hasIntent } from '@common/features/MailComposer/mailComposeIntent'
import { ensureSdkSignedIn } from '@common/utils/sdkSession'
import { useEffect, useState } from 'react'

// The contract of Twake Chat: twake-space-chat D960
export const CHAT_ACTION = 'OPEN'
export const CHAT_TYPE = 'io.cozy.chat.conversations'

/**
 * Whether the user is on the platform and one of its apps serves the Chat
 * intent. Without it, the chat actions keep their link to Twake Chat.
 */
export function useChatIntentAvailability(): boolean {
  const platformURL = useAppSelector(selectPlatformURL)
  const idToken = useAppSelector(state => state.user.tokens?.id_token)
  const [isAvailable, setIsAvailable] = useState(false)

  useEffect(() => {
    setIsAvailable(false)
    if (!platformURL || !idToken) return
    let isActive = true
    const check = async (): Promise<void> => {
      try {
        const sdk = await ensureSdkSignedIn(platformURL, idToken)
        const apps = await sdk.getAllApps()
        if (isActive) setIsAvailable(hasIntent(apps, CHAT_ACTION, CHAT_TYPE))
        // eslint-disable-next-line no-restricted-syntax -- expected: off the platform, the chat actions keep their link
      } catch {
        if (isActive) setIsAvailable(false)
      }
    }
    void check()
    return (): void => {
      isActive = false
    }
  }, [platformURL, idToken])

  return isAvailable
}
