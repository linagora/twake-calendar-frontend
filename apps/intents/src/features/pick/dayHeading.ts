import type { PickClock } from './pickDays'

const ONE_DAY_MS = 24 * 60 * 60 * 1000

/** What a heading needs from the translations */
export interface HeadingTexts {
  t: (key: string) => string
  clock: PickClock
}

const dayAfter = (key: string): string =>
  new Date(Date.parse(`${key}T00:00:00Z`) + ONE_DAY_MS)
    .toISOString()
    .slice(0, 10)

/**
 * The heading of a day: "Today", "Tomorrow", else the weekday and the date in
 * the language of the user, with the year only when it is not the current
 * one. The day is a calendar date, so it is read at noon UTC, in UTC, and
 * never shifts with a zone.
 */
export function dayHeading(key: string, { t, clock }: HeadingTexts): string {
  if (key === clock.todayKey) return t('menubar.today')
  if (key === dayAfter(clock.todayKey)) return t('intents.pick.tomorrow')
  const isOtherYear = key.slice(0, 4) !== clock.todayKey.slice(0, 4)
  return new Date(`${key}T12:00:00Z`).toLocaleDateString(t('locale'), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(isOtherYear ? { year: 'numeric' as const } : {}),
    timeZone: 'UTC'
  })
}
