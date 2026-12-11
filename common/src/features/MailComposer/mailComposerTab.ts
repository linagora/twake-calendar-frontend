import { useAppSelector } from '@common/app/hooks'
import { buildMailComposerUrl, resolveMailSpaUrl } from '@linagora/twake-utils'
import type { MailComposeRequest } from './mailComposeIntent'

/** The URL of Twake Mail (MAIL_SPA_URL) for the user, null when unset. */
export function useMailSpaUrl(): string | null {
  const workplaceFqdn = useAppSelector(
    state => state.user.userData?.workplaceFqdn
  )
  const userEmail = useAppSelector(state => state.user.userData?.email)
  return resolveMailSpaUrl(window.MAIL_SPA_URL, {
    localpart: userEmail?.split('@')[0] ?? '',
    workplaceFqdn,
    workplaceFqdnFallback: window.WORKPLACE_FQDN_FALLBACK
  })
}

/** Opens the new email in Twake Mail, in a new tab. */
export function openMailComposerInNewTab(
  mailSpaUrl: string,
  { to, subject }: MailComposeRequest
): void {
  const url = buildMailComposerUrl(mailSpaUrl, to, subject)
  if (url) window.open(url, '_blank', 'noopener,noreferrer')
}
