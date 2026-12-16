import { type RootState } from '@common/app/store'
import { fetchCalendars } from '@common/features/Calendars/CalendarDAO'
import {
  CalendarData,
  CalendarList
} from '@common/features/Calendars/types/CalendarData'
import { RejectedError } from '@common/features/Calendars/types/RejectedError'
import { normalizeCalendar } from '@common/features/Calendars/utils/normalizeCalendar'
import { OpenPaasUserData } from '@common/features/User/type/OpenPaasUserData'
import { fetchCurrentUser } from '@common/features/User/UserDao'
import {
  Calendar,
  CalendarInvite,
  DelegationAccess
} from '@common/types/CalendarTypes'
import { defaultColors } from '@common/utils/defaultColors'
import {
  formatReduxError,
  httpStatusOf,
  toRejectedError
} from '@common/utils/errorUtils'
import { getAccessiblePair } from '@common/utils/getAccessiblePair'
import { createTheme } from '@mui/material/styles'
import { ReducerCreators } from '@reduxjs/toolkit'
import { CalendarState } from '../CalendarSlice'
import { getOwnerOrResourceData } from './helpers'

// Built at the first calendar with a colour, not when the module loads: the
// intents page imports it at boot
let theme: ReturnType<typeof createTheme> | null = null
const getTheme = (): ReturnType<typeof createTheme> => (theme ??= createTheme())

/** The error of a calendar home the server does not have (a 404): no calendar */
export const CALENDAR_HOME_NOT_FOUND_ERROR =
  'TRANSLATION:error.calendarsNotFound'

// A 404 on the calendar home (the calendar was hard deleted server side) must
// not prevent the application from starting: report it as null so the caller
// can keep the calendars it already has and only warn the user.
async function fetchCalendarsOrNull(
  userId: string
): Promise<CalendarList | null> {
  try {
    return await fetchCalendars(userId)
  } catch (err) {
    if (httpStatusOf(err) === 404) {
      console.error('Calendar home not found:', err)
      return null
    }
    throw err
  }
}

export const getCalendarsListThunk = (
  create: ReducerCreators<CalendarState>
): ReturnType<
  typeof create.asyncThunk<
    { importedCalendars: Record<string, Calendar>; errors: string },
    void,
    { rejectValue: RejectedError }
  >
> =>
  create.asyncThunk<
    { importedCalendars: Record<string, Calendar>; errors: string },
    void,
    { rejectValue: RejectedError }
  >(
    async (_, { rejectWithValue, getState }) => {
      const state = getState() as RootState
      const existingCalendars = state.calendars.list || {}
      const existingUser = { id: state.user?.userData?.openpaasId || undefined }
      try {
        const user = existingUser.id ? existingUser : await fetchCurrentUser()
        if (!user.id) {
          return rejectWithValue(toRejectedError('User not found'))
        }

        const calendars = await fetchCalendarsOrNull(user.id)
        if (!calendars) {
          return {
            importedCalendars: existingCalendars,
            errors: CALENDAR_HOME_NOT_FOUND_ERROR
          }
        }
        const rawCalendars = calendars._embedded?.['dav:calendar'] ?? []

        const errors: string[] = []

        const normalizedCalendars = rawCalendars.map((cal: CalendarData) =>
          normalizeCalendar(cal, user.id as string)
        )

        const ownerDataMap = await fetchCalendarsOwnerData(
          normalizedCalendars,
          errors
        )

        const fetchedCalendars = buildFetchedCalendars(
          normalizedCalendars,
          ownerDataMap
        )

        const importedCalendars = mergeCalendars(
          fetchedCalendars,
          existingCalendars
        )

        return {
          importedCalendars,
          errors: errors.join('\n')
        }
      } catch (err) {
        return rejectWithValue(toRejectedError(err))
      }
    },
    {
      pending: state => {
        state.pending = true
      },
      fulfilled: (state, action) => {
        state.pending = false
        state.error = action.payload.errors.length
          ? action.payload.errors
          : null

        Object.entries(action.payload.importedCalendars).forEach(
          ([id, cal]) => {
            // The server list only describes the calendar: what the store
            // knows of its content -- the events, the sync token they are as
            // fresh as, the pending reloads -- stays. Dropping the sync token
            // would make the refresh following a change a no-op, and the
            // change would never show up.
            const known = state.list[id]
            state.list[id] = {
              ...cal,
              events: known?.events || {},
              syncToken: known?.syncToken,
              lastCacheCleared: known?.lastCacheCleared,
              lastRangesOutdated: known?.lastRangesOutdated
            }
          }
        )
        // Remove calendars that no longer exist
        Object.keys(state.list).forEach(id => {
          if (!action.payload.importedCalendars[id]) {
            Reflect.deleteProperty(state.list, id)
          }
        })
      },
      rejected: (state, action) => {
        state.pending = false
        if (action.payload?.status !== 401) {
          state.error =
            action.payload?.message ||
            action.error.message ||
            'Failed to load calendars'
        }
      }
    }
  )

async function fetchCalendarsOwnerData(
  normalizedCalendars: Array<{ cal: CalendarData; ownerId: string }>,
  errors: string[]
): Promise<Map<string, OpenPaasUserData>> {
  const uniqueOwnerIds = Array.from(
    new Set(normalizedCalendars.map(({ ownerId }) => ownerId).filter(Boolean))
  )

  const ownerDataMap = new Map<string, OpenPaasUserData>()
  const OWNER_BATCH_SIZE = 20

  const mapOwnerData = async (ownerId: string): Promise<void> => {
    try {
      const data = await getOwnerOrResourceData(ownerId)
      ownerDataMap.set(ownerId, data)
    } catch (error) {
      console.error(`Failed to fetch details for ${ownerId}:`, error)
      ownerDataMap.set(ownerId, {
        id: ownerId,
        firstname: '',
        lastname: 'Unknown User',
        emails: []
      })
      errors.push(formatReduxError(error))
    }
  }

  for (let i = 0; i < uniqueOwnerIds.length; i += OWNER_BATCH_SIZE) {
    const chunk = uniqueOwnerIds.slice(i, i + OWNER_BATCH_SIZE)
    await Promise.all(chunk.map(ownerId => mapOwnerData(ownerId)))
  }

  return ownerDataMap
}

function buildFetchedCalendars(
  normalizedCalendars: Array<{
    cal: CalendarData
    description?: string
    delegated: boolean
    link?: string
    id: string
    ownerId: string
    visibility: 'private' | 'public'
    access?: DelegationAccess
  }>,
  ownerDataMap: Map<string, OpenPaasUserData>
): Record<string, Calendar> {
  const fetchedCalendars: Record<string, Calendar> = {}

  normalizedCalendars.forEach(
    ({
      cal,
      description,
      delegated,
      link,
      id,
      ownerId,
      visibility,
      access
    }) => {
      const ownerData = ownerDataMap.get(ownerId) || {
        id: ownerId,
        firstname: '',
        lastname: 'Unknown User',
        emails: []
      }

      const rawColor = cal['apple:color']
      const color = rawColor
        ? {
            light: rawColor,
            dark: getAccessiblePair(rawColor, getTheme())
          }
        : defaultColors[0]

      const invite: CalendarInvite[] = (
        (cal.invite ?? []) as Array<{
          href: string
          principal: string
          access: number
          inviteStatus: number
        }>
      ).filter((inv): inv is CalendarInvite => [2, 3, 5].includes(inv.access))

      const owner: OpenPaasUserData = ownerData.teamCalendar
        ? {
            ...ownerData,
            emails: invite.map(inv =>
              inv.href.replace('mailto:', '').toLowerCase()
            )
          }
        : ownerData

      if (!fetchedCalendars[id] || delegated) {
        fetchedCalendars[id] = {
          id,
          name: cal['dav:name'] ?? '',
          link: link ?? '',
          owner,
          description,
          delegated,
          color,
          visibility,
          access,
          events: {},
          invite
        }
      }
    }
  )

  return fetchedCalendars
}

function mergeCalendars(
  fetchedCalendars: Record<string, Calendar>,
  existingCalendars: Record<string, Calendar>
): Record<string, Calendar> {
  const importedCalendars: Record<string, Calendar> = {}

  const fetchedIds = new Set(Object.keys(fetchedCalendars))
  const existingIds = new Set(Object.keys(existingCalendars))

  const added = [...fetchedIds].filter(id => !existingIds.has(id))

  existingIds.forEach(id => {
    if (fetchedIds.has(id)) {
      const existingCal = existingCalendars[id]
      const fetchedCal = fetchedCalendars[id]

      if (fetchedCal) {
        importedCalendars[id] = {
          ...fetchedCal,
          events: existingCal.events || {}
        }
      }
    }
  })

  // Add new calendars
  added.forEach(id => {
    importedCalendars[id] = fetchedCalendars[id]
  })

  return importedCalendars
}
