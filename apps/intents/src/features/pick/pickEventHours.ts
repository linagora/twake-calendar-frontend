import { formatMobileEventSpan } from '@common/features/Search/mobileSearchResultsComponents'
import { lastDayOf } from '@common/features/Search/searchResultsComponents'
import type { CalendarEvent } from '@common/types/EventsTypes'

/** What the hours of an event need from the user */
export interface HoursTexts {
  t: (key: string) => string
  timeZone: string
}

/**
 * The hours of an event under its day heading: "10:00 - 10:30" (the order and
 * the 12 or 24 hour clock are those of the language); "All day"; an event
 * over several days gives its end day too ("20 Oct 18:00 - 21 Oct 09:00").
 * Reuses the text of the search results on a phone.
 */
export function eventHours(
  event: CalendarEvent,
  { t, timeZone }: HoursTexts
): string {
  const start = new Date(event.start)
  const end = event.end ? new Date(event.end) : start
  const span = formatMobileEventSpan(
    start,
    end,
    !!event.allday,
    t('locale'),
    timeZone
  )
  if (!event.allday || !span) return span ?? t('event.form.allDay')
  const lastDay = lastDayOf(start, end, true)
  const day = lastDay.toLocaleDateString(t('locale'), {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC'
  })
  return `${t('event.form.allDay')} · ${t('event.list.until')} ${day}`
}
