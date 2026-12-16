import { Chip, Stack, Typography } from '@linagora/twake-mui'
import RepeatIcon from '@mui/icons-material/Repeat'
import type { CalendarEvent } from '@common/types/EventsTypes'
import type { JSX } from 'react'
import { useI18n } from 'twake-i18n'
import { eventHours } from './pickEventHours'
import { isRunning, type PickClock } from './pickDays'

export interface PickEventScheduleProps {
  event: CalendarEvent
  clock: PickClock
}

/**
 * The line under a title: the hours, "Recurring" with the repeat icon for a
 * series, and "Now" for an event that has started. Used by PickEventRow.
 */
export function PickEventSchedule({
  event,
  clock
}: PickEventScheduleProps): JSX.Element {
  const { t } = useI18n()
  return (
    <Stack
      direction="row"
      spacing={1}
      sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 0.5 }}
    >
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {eventHours(event, { t, timeZone: clock.timeZone })}
      </Typography>
      {event.recurrenceId && (
        <Stack
          direction="row"
          spacing={0.5}
          sx={{ alignItems: 'center', color: 'text.secondary' }}
        >
          <RepeatIcon sx={{ fontSize: 16 }} aria-hidden />
          <Typography variant="body2">{t('intents.pick.recurring')}</Typography>
        </Stack>
      )}
      {isRunning(event, clock) && (
        <Chip
          size="small"
          color="primary"
          label={t('intents.pick.now')}
          sx={{ height: 20 }}
        />
      )}
    </Stack>
  )
}
