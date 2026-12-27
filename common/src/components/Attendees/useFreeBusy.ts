import {
  getFreeBusyForAddedAttendee,
  getFreeBusyForEventAttendees
} from '@common/features/Events/FreeBusyApi'
import { fetchUserByEmail } from '@common/features/User/UserDao'
import { EmailAddress } from '@common/types/EmailAddress'
import moment from 'moment-timezone'
import { useEffect, useRef, useState } from 'react'

export type FreeBusyStatus = 'free' | 'busy' | 'loading' | 'contact' | 'unknown'
export type FreeBusyMap = Record<string, FreeBusyStatus>

interface Attendee {
  email: string
  userId?: string | null
}

interface ResolvedAttendee {
  email: string
  userId: string
}

const USER_ID_RESOLUTION_BATCH_SIZE = 20

// email → lookup of its userId (null when the directory knows no such user),
// kept for the lifetime of the hook so that toggling or re-rendering does not
// query the directory again. The pending lookup is kept, so that overlapping
// runs share it; a failed lookup is evicted, so that a later run retries it.
type UserIdCache = Map<string, Promise<string | null>>

// Tells a run whether its effect was cleaned up, so it dispatches no more
// directory lookups
type IsCancelled = () => boolean

// Helpers
function lookUpUserId(
  email: string,
  cache: UserIdCache
): Promise<string | null> {
  const cached = cache.get(email)
  if (cached) return cached
  const lookup = fetchUserByEmail(email).then(users => users[0]?._id ?? null)
  cache.set(email, lookup)
  lookup.catch(() => cache.delete(email))
  return lookup
}

async function resolveUserId(
  attendee: Attendee,
  cache: UserIdCache
): Promise<string | null> {
  if (attendee.userId) return attendee.userId
  const email = EmailAddress.parse(attendee.email)
  if (!email) return null
  return lookUpUserId(email.value, cache).catch(() => null)
}

async function resolveBatch(
  attendees: Attendee[],
  cache: UserIdCache
): Promise<ResolvedAttendee[]> {
  const results = await Promise.all(
    attendees.map(async a => {
      const userId = await resolveUserId(a, cache)
      return userId ? { email: a.email, userId } : null
    })
  )
  return results.filter((r): r is ResolvedAttendee => r !== null)
}

function toBatches<T>(items: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, i) =>
    items.slice(i * size, (i + 1) * size)
  )
}

async function resolveAll(
  attendees: Attendee[],
  cache: UserIdCache,
  isCancelled: IsCancelled
): Promise<ResolvedAttendee[]> {
  return toBatches(attendees, USER_ID_RESOLUTION_BATCH_SIZE).reduce<
    Promise<ResolvedAttendee[]>
  >(async (previous, batch) => {
    const resolved = await previous
    if (isCancelled()) return resolved
    return [...resolved, ...(await resolveBatch(batch, cache))]
  }, Promise.resolve([]))
}

export function hasFreeBusyConflict(data: unknown): boolean {
  try {
    const jcal = (data as { data: unknown[] }).data
    if (!Array.isArray(jcal) || jcal[0] !== 'vcalendar') return false
    const components = jcal[2] as unknown[][]
    return Array.isArray(components) && components.some(isVFreeBusyWithConflict)
  } catch {
    return false
  }
}

function isVFreeBusyWithConflict(component: unknown): boolean {
  if (!Array.isArray(component) || component[0] !== 'vfreebusy') return false
  const props = component[1] as unknown[][]
  return (
    Array.isArray(props) &&
    props.some(p => Array.isArray(p) && p[0] === 'freebusy')
  )
}

function toUtcIcal(datetime: string, timezone: string): string {
  return moment.tz(datetime, timezone).utc().format('YYYYMMDDTHHmmss')
}

async function fetchFreeBusyMap(
  attendees: Attendee[],
  cache: UserIdCache,
  isCancelled: IsCancelled,
  fetcher: (resolved: ResolvedAttendee[]) => Promise<FreeBusyMap>
): Promise<FreeBusyMap> {
  const resolved = await resolveAll(attendees, cache, isCancelled)
  const resolvedEmails = new Set(resolved.map(r => r.email))

  const unresolved: FreeBusyMap = Object.fromEntries(
    attendees
      .filter(a => !resolvedEmails.has(a.email))
      .map(a => [a.email, 'unknown'])
  )

  if (resolved.length === 0 || isCancelled()) return unresolved

  const fetched = await fetcher(resolved)
  return { ...unresolved, ...fetched }
}

function toLoadingMap(attendees: Attendee[]): FreeBusyMap {
  return Object.fromEntries(attendees.map(a => [a.email, 'loading']))
}

function toUnknownMap(attendees: Attendee[]): FreeBusyMap {
  return Object.fromEntries(attendees.map(a => [a.email, 'unknown']))
}

function toFreeBusyMap(
  resolved: ResolvedAttendee[]
): (busyByUserId: Record<string, boolean>) => FreeBusyMap {
  const userIdToEmail = Object.fromEntries(
    resolved.map(({ email, userId }) => [userId, email])
  )
  return busyByUserId =>
    Object.fromEntries(
      Object.entries(busyByUserId).flatMap(([uid, busy]) => {
        const email = userIdToEmail[uid]
        return email ? [[email, busy ? 'busy' : 'free']] : []
      })
    )
}

interface UseAttendeesFreeBusyOptions {
  existingAttendees: Attendee[]
  newAttendees: Attendee[]
  start: string
  end: string
  timezone: string
  eventUid?: string | null
  enabled?: boolean
}

export function useAttendeesFreeBusy({
  existingAttendees,
  newAttendees,
  start,
  end,
  timezone,
  eventUid,
  enabled = true
}: UseAttendeesFreeBusyOptions): FreeBusyMap {
  const [statusMap, setStatusMap] = useState<FreeBusyMap>({})
  const fetchedNewEmailsRef = useRef<Set<string>>(new Set())
  const userIdCacheRef = useRef<UserIdCache>(new Map())

  const existingKey = existingAttendees.map(a => a.email).join(',')
  const newKey = newAttendees.map(a => a.email).join(',')

  useEffect(() => {
    fetchedNewEmailsRef.current = new Set()
    setStatusMap({})
  }, [start, end, timezone])

  useEffect(() => {
    if (
      !enabled ||
      !start ||
      !end ||
      !eventUid ||
      existingAttendees.length === 0
    )
      return

    let cancelled = false
    setStatusMap(prev => ({ ...prev, ...toLoadingMap(existingAttendees) }))

    fetchFreeBusyMap(
      existingAttendees,
      userIdCacheRef.current,
      () => cancelled,
      resolved =>
        getFreeBusyForEventAttendees(
          resolved.map(r => r.userId),
          toUtcIcal(start, timezone),
          toUtcIcal(end, timezone),
          eventUid
        ).then(toFreeBusyMap(resolved))
    )
      .then(updates => {
        if (!cancelled) {
          setStatusMap(prev => ({ ...prev, ...updates }))
        }
        return
      })
      .catch(() => {
        if (!cancelled)
          setStatusMap(prev => ({
            ...prev,
            ...toUnknownMap(existingAttendees)
          }))
      })

    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existingKey, start, end, eventUid, enabled, timezone])

  useEffect(() => {
    if (!enabled || !start || !end) return

    const currentEmails = new Set(newAttendees.map(a => a.email))
    const removedEmails = [...fetchedNewEmailsRef.current].filter(
      e => !currentEmails.has(e)
    )
    if (removedEmails.length > 0) {
      removedEmails.forEach(e => {
        fetchedNewEmailsRef.current.delete(e)
      })
      setStatusMap(prev => {
        const next = { ...prev }
        removedEmails.forEach(e => {
          delete next[e]
        })
        return next
      })
    }

    const toFetch = newAttendees.filter(
      a => !fetchedNewEmailsRef.current.has(a.email)
    )
    if (toFetch.length === 0) return

    let cancelled = false
    setStatusMap(prev => ({ ...prev, ...toLoadingMap(toFetch) }))
    fetchFreeBusyMap(
      toFetch,
      userIdCacheRef.current,
      () => cancelled,
      resolved =>
        Promise.all(
          resolved.map(async ({ email, userId }) => {
            try {
              const busy = await getFreeBusyForAddedAttendee(
                userId,
                moment.tz(start, timezone).utc().format('YYYYMMDDTHHmmss'),
                moment.tz(end, timezone).utc().format('YYYYMMDDTHHmmss')
              )
              return [email, busy ? 'busy' : 'free'] as const
            } catch {
              return [email, 'unknown'] as const
            }
          })
        ).then(Object.fromEntries)
    )
      .then(updates => {
        if (!cancelled) {
          Object.keys(updates).forEach(e => {
            fetchedNewEmailsRef.current.add(e)
          })
          setStatusMap(prev => ({ ...prev, ...updates }))
        }
        return
      })
      .catch(() => {
        if (!cancelled) {
          toFetch.forEach(a => {
            fetchedNewEmailsRef.current.add(a.email)
          })
          setStatusMap(prev => ({ ...prev, ...toUnknownMap(toFetch) }))
        }
      })

    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newKey, start, end, enabled, timezone])

  return statusMap
}
