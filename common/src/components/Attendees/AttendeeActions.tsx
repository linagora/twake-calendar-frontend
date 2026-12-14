import type { JSX } from 'react'
import { ContactPopover } from '@linagora/twake-mui'
import { useI18n } from 'twake-i18n'
import { useNavigate } from 'react-router'
import { useAppSelector } from '@common/app/hooks'
import { resolveChatSpaUrl } from '@linagora/twake-utils'
import { useMailComposer } from '@common/features/MailComposer/useMailComposer'
import { useCheckInternalUser } from './useCheckInternalUser'
import { userAttendee } from '@common/features/User/models/attendee'

const getUserNameFromEmail = (email: string | undefined): string => {
  return email?.split('@')[0] || ''
}

export function AttendeeActions({
  attendee
}: {
  attendee: userAttendee
}): JSX.Element {
  const { t } = useI18n()
  const navigate = useNavigate()

  const workplaceFqdn = useAppSelector(
    state => state.user.userData?.workplaceFqdn
  )
  const userEmail = useAppSelector(state => state.user.userData?.email)

  const { canComposeMail, composeMail } = useMailComposer()

  const chatSpaUrl = resolveChatSpaUrl(window.CHAT_SPA_URL, {
    localpart: getUserNameFromEmail(userEmail),
    workplaceFqdn,
    workplaceFqdnFallback: window.WORKPLACE_FQDN_FALLBACK,
    target: getUserNameFromEmail(attendee.cal_address)
  })

  const { isInternalUser, loading } = useCheckInternalUser(
    attendee.cal_address,
    chatSpaUrl
  )

  return (
    <>
      {canComposeMail && (
        <ContactPopover.EmailAction
          onClick={() => composeMail({ to: [attendee.cal_address] })}
        />
      )}
      {chatSpaUrl && (
        <ContactPopover.ChatAction
          url={chatSpaUrl}
          label={
            !isInternalUser
              ? t('tooltip.cannotOpenChatExternalUser')
              : t('tooltip.openChat', { attendee: attendee.cn })
          }
          disabled={!isInternalUser || loading}
        />
      )}
      <ContactPopover.CalendarAction
        label={t('tooltip.createEventWithAttendee', { attendee: attendee.cn })}
        onClick={() => {
          navigate(
            `/newEvent?attendee=${encodeURIComponent(attendee.cal_address)}`
          )
        }}
      />
    </>
  )
}
