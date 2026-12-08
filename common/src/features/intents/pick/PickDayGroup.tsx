import { Box, List, Typography } from '@linagora/twake-mui'
import type { JSX } from 'react'
import { useId } from 'react'
import { useI18n } from 'twake-i18n'
import { dayHeading } from './dayHeading'
import type { DayGroup, PickClock } from './pickDays'
import { PickEventRow } from './PickEventRow'
import { uidOf } from '../pickEventIntent'

export interface PickDayGroupProps {
  group: DayGroup
  clock: PickClock
  /** The UID being read after the choice, null when none */
  readingUid: string | null
  onPick: (uid: string) => void
}

/**
 * The events of one day: its heading, a real heading that sticks under the
 * search while the list scrolls (on the colour of the page, background.default),
 * and a list labelled by it. Used by PickEventChoices.
 */
export function PickDayGroup({
  group,
  clock,
  readingUid,
  onPick
}: PickDayGroupProps): JSX.Element {
  const { t } = useI18n()
  const headingId = useId()
  return (
    <Box component="section">
      <Typography
        id={headingId}
        component="h2"
        variant="subtitle2"
        className="u-ph-1-half u-pv-half"
        sx={{
          position: 'sticky',
          top: 0,
          zIndex: 1,
          bgcolor: 'background.default',
          color: 'text.secondary'
        }}
      >
        {dayHeading(group.key, { t, clock })}
      </Typography>
      <List
        aria-labelledby={headingId}
        aria-busy={readingUid !== null}
        disablePadding
      >
        {group.events.map(event => (
          <PickEventRow
            key={event.uid}
            event={event}
            clock={clock}
            isReading={readingUid === uidOf(event)}
            onPick={() => onPick(uidOf(event))}
          />
        ))}
      </List>
    </Box>
  )
}
