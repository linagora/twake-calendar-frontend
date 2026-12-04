import type { CalendarEvent } from '@common/types/EventsTypes'
import { Box } from '@linagora/twake-mui'
import type { JSX } from 'react'
import { PickDayGroup } from './PickDayGroup'
import { PickEmptyState } from './PickEmptyState'
import { groupByDay, type PickClock } from './pickDays'

export interface PickEventChoicesProps {
  events: CalendarEvent[]
  /** True when the user has no coming event, false when none matches the search */
  hasNoEvent: boolean
  clock: PickClock
  readingUid: string | null
  onPick: (uid: string) => void
}

/**
 * Height of the list: the page asks the client for the height of its content
 * (IntentFrame), so the list may not grow with the number of events. A fixed
 * height, never a share of the viewport: the frame is as high as the page
 * asked, so `vh` would keep it from growing back.
 */
const LIST_MAX_HEIGHT = 440

/**
 * The events to choose from, grouped by day in a region that scrolls alone
 * (the title and the search stay in view), or the message that there is none.
 * Used by PickEventIntentPage.
 */
export function PickEventChoices({
  events,
  hasNoEvent,
  clock,
  readingUid,
  onPick
}: PickEventChoicesProps): JSX.Element {
  if (events.length === 0) return <PickEmptyState hasNoEvent={hasNoEvent} />
  return (
    <Box sx={{ maxHeight: LIST_MAX_HEIGHT, overflowY: 'auto' }}>
      {groupByDay(events, clock).map(group => (
        <PickDayGroup
          key={group.key}
          group={group}
          clock={clock}
          readingUid={readingUid}
          onPick={onPick}
        />
      ))}
    </Box>
  )
}
