import type { CalendarEvent } from '@common/types/EventsTypes'
import { Typography } from '@linagora/twake-mui'
import type { JSX } from 'react'
import { useI18n } from 'twake-i18n'

/**
 * Where the event takes place, on one line cut with an ellipsis: its place and
 * "Video conference" when it has one (never its address), else nothing. Used
 * by PickEventRow.
 */
export function PickEventPlace({
  event
}: {
  event: CalendarEvent
}): JSX.Element | null {
  const { t } = useI18n()
  const place = [
    event.location,
    event.x_openpass_videoconference && t('intents.pick.videoConference')
  ]
    .filter(Boolean)
    .join(' · ')
  if (!place) return null
  return (
    <Typography variant="body2" noWrap sx={{ color: 'text.secondary' }}>
      {place}
    </Typography>
  )
}
