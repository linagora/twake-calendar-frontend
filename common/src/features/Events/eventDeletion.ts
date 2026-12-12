import type { AppDispatch, RootState } from '@common/app/store'
import {
  addPendingDeletion,
  deleteEvent,
  deleteEventInstance,
  markPendingDeletionCommitting,
  removeEvent,
  removePendingDeletion,
  setCalendarError
} from '@common/features/Calendars/CalendarSlice'
import { PendingDeletion } from '@common/features/Calendars/types/PendingDeletion'
import { CalendarEvent } from '@common/types/EventsTypes'
import { isRejected } from '@reduxjs/toolkit'

type Thunk<T> = (dispatch: AppDispatch, getState: () => RootState) => T

const STORAGE_KEY = 'pendingEventDeletions'

let nextDeletionId = 0

export function isHiddenByPendingDeletion(
  event: CalendarEvent,
  pendingDeletions: PendingDeletion[]
): boolean {
  return pendingDeletions.some(
    deletion =>
      deletion.calId === event.calId &&
      // every occurrence of a series shares the URL of its calendar object
      (deletion.scope === 'all'
        ? deletion.event.URL === event.URL
        : deletion.event.uid === event.uid)
  )
}

const findDeletion = (
  getState: () => RootState,
  id: string
): PendingDeletion | undefined =>
  getState().calendars.pendingDeletions?.find(d => d.id === id)

// One key per user: a deletion left unsent is only ever sent by its author
const storageKey = (getState: () => RootState): string | undefined => {
  const userId = getState().user?.userData?.openpaasId
  return userId ? `${STORAGE_KEY}:${userId}` : undefined
}

// A deletion left unsent longer than this is dropped rather than sent
export const SAVED_DELETION_MAX_AGE_MS = 24 * 60 * 60 * 1000

// Only what sending the deletion again needs: the browser keeps no title,
// description, location or attendee of the event the user wanted gone
type SavedEvent = Pick<
  CalendarEvent,
  'uid' | 'URL' | 'calId' | 'recurrenceId' | 'start'
>

interface SavedDeletion {
  id: string
  calId: string
  scope: PendingDeletion['scope']
  savedAt: number
  event: SavedEvent
}

const toSavedDeletion = ({
  id,
  calId,
  scope,
  savedAt,
  event
}: PendingDeletion): SavedDeletion => ({
  id,
  calId,
  scope,
  savedAt: savedAt ?? Date.now(),
  event: {
    uid: event.uid,
    URL: event.URL,
    calId: event.calId,
    recurrenceId: event.recurrenceId,
    start: event.start
  }
})

const fromSavedDeletion = ({
  event,
  ...deletion
}: SavedDeletion): PendingDeletion => ({
  ...deletion,
  event: event as CalendarEvent,
  committing: false
})

const isSavedDeletion = (value: unknown): value is SavedDeletion => {
  const deletion = value as Partial<SavedDeletion> | null
  return (
    typeof deletion?.id === 'string' &&
    typeof deletion.calId === 'string' &&
    (deletion.scope === 'solo' || deletion.scope === 'all') &&
    typeof deletion.event?.uid === 'string' &&
    typeof deletion.event.URL === 'string'
  )
}

const isFresh = (deletion: SavedDeletion, now: number): boolean =>
  now - deletion.savedAt < SAVED_DELETION_MAX_AGE_MS

/**
 * The page may be reloaded or closed while a deletion waits for its undo or
 * for the server: the request is then lost, so every deletion the server has
 * not answered yet is kept here and sent again at the next start of the app.
 */
function saveUnsentDeletions(getState: () => RootState): void {
  const key = storageKey(getState)
  if (!key) return
  const unsent = (getState().calendars.pendingDeletions ?? []).map(
    toSavedDeletion
  )
  try {
    if (unsent.length) localStorage.setItem(key, JSON.stringify(unsent))
    else localStorage.removeItem(key)
  } catch (error) {
    console.error('Failed to save the pending deletions:', error)
  }
}

function readSavedDeletions(getState: () => RootState): PendingDeletion[] {
  const key = storageKey(getState)
  if (!key) return []
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    const now = Date.now()
    return Array.isArray(saved)
      ? saved
          .filter(isSavedDeletion)
          // entries saved before savedAt existed count from now
          .map(deletion => ({ ...deletion, savedAt: deletion.savedAt ?? now }))
          .filter(deletion => isFresh(deletion, now))
          .map(fromSavedDeletion)
      : []
  } catch {
    return []
  }
}

/**
 * Forgets the deletions every user of this browser left unsent. Called at
 * logout, so that nothing of them outlives the session.
 */
export function clearSavedDeletions(): void {
  try {
    Object.keys(localStorage)
      .filter(key => key.startsWith(`${STORAGE_KEY}:`))
      .forEach(key => localStorage.removeItem(key))
  } catch (error) {
    console.error('Failed to clear the pending deletions:', error)
  }
}

/**
 * Drops every deletion of the session, then forgets the saved ones. Called at
 * logout: an undo timer firing before the page leaves then finds no deletion,
 * so it neither sends it nor saves it again, and a request already sent saves
 * nothing once answered.
 */
export const discardUnsentDeletions =
  (): Thunk<void> => (dispatch, getState) => {
    const deletions = getState().calendars.pendingDeletions ?? []
    deletions.forEach(({ id }) => dispatch(removePendingDeletion(id)))
    clearSavedDeletions()
  }

/**
 * Hides the event from the grid without telling the server yet, so that an
 * undo sends nothing: guests never get a cancellation followed by a new
 * invitation. Returns the id to commit or undo the deletion with.
 */
export const scheduleEventDeletion =
  ({
    calId,
    event,
    scope
  }: {
    calId: string
    event: CalendarEvent
    scope: 'solo' | 'all'
  }): Thunk<string> =>
  (dispatch, getState) => {
    const id = `deletion-${Date.now()}-${++nextDeletionId}`
    dispatch(
      addPendingDeletion({
        id,
        calId,
        event: { ...event, calId },
        scope,
        committing: false,
        savedAt: Date.now()
      })
    )
    saveUnsentDeletions(getState)
    return id
  }

export const undoEventDeletion =
  (id: string): Thunk<void> =>
  (dispatch, getState) => {
    const deletion = findDeletion(getState, id)
    if (!deletion || deletion.committing) return
    dispatch(removePendingDeletion(id))
    saveUnsentDeletions(getState)
  }

/**
 * Sends the deletion. The event stays hidden while the request runs; on
 * failure it shows up again, next to the error the thunks report.
 */
export const commitEventDeletion =
  (id: string): Thunk<Promise<void>> =>
  async (dispatch, getState) => {
    const deletion = findDeletion(getState, id)
    if (!deletion || deletion.committing) return
    dispatch(markPendingDeletionCommitting(id))
    saveUnsentDeletions(getState)

    const { calId, event, scope } = deletion
    let succeeded = false
    if (scope === 'solo') {
      const calendar = getState().calendars.list[calId]
      // never fall back on deleting the URL: the whole series shares it
      if (calendar) {
        const result = await dispatch(
          deleteEventInstance({ cal: calendar, event })
        )
        succeeded = !isRejected(result)
      } else {
        dispatch(setCalendarError('TRANSLATION:error.deleteEventFailed'))
      }
    } else {
      const result = await dispatch(
        deleteEvent({ calId, eventId: event.uid, eventURL: event.URL })
      )
      succeeded = !isRejected(result)
    }

    if (succeeded) {
      // drop the occurrences now: the refresh that follows comes later
      Object.values(getState().calendars.list[calId]?.events ?? {})
        .filter(e => isHiddenByPendingDeletion(e, [deletion]))
        .forEach(e =>
          dispatch(removeEvent({ calendarUid: calId, eventUid: e.uid }))
        )
    }
    dispatch(removePendingDeletion(id))
    saveUnsentDeletions(getState)
  }

// Sends again the deletions a reload or a closed tab cut short. The ones of the
// current session wait for their undo as usual.
export const resumeUnsentDeletions =
  (): Thunk<Promise<void>> => async (dispatch, getState) => {
    const known = new Set(
      (getState().calendars.pendingDeletions ?? []).map(d => d.id)
    )
    const resumed = readSavedDeletions(getState).filter(
      deletion => !known.has(deletion.id)
    )
    resumed.forEach(deletion => dispatch(addPendingDeletion(deletion)))
    // rewrites the storage without the expired entries, in the minimal form
    saveUnsentDeletions(getState)
    await Promise.all(
      resumed.map(deletion => dispatch(commitEventDeletion(deletion.id)))
    )
  }
