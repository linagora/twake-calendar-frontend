import { useAppDispatch, useAppSelector } from '@common/app/hooks'
import { getEventByUid } from '@common/features/Calendars/CalendarSlice'
import { useRef, useState } from 'react'
import { pickedEvent, type PickedEvent } from '../pickEventIntent'

/** What the page does with a choice */
export interface PickState {
  pick: (uid: string) => void
  hasFailed: boolean
  /** The UID being read, null when none: then every row answers a click */
  readingUid: string | null
}

/**
 * Reads the series of the UID as stored (its master, which the list does not
 * hold), once the user chose it, and gives the client its result. A failed
 * read, or a master that is cancelled or gone, shows an error and answers
 * nothing: the user may choose again. Used by PickEventIntentPage.
 */
export function usePick(
  settle: (result: PickedEvent | null) => void
): PickState {
  const dispatch = useAppDispatch()
  const userId = useAppSelector(state => state.user.userData?.openpaasId) ?? ''
  const [hasFailed, setHasFailed] = useState(false)
  // While an event is read, other choices do nothing: a slow read must not
  // answer another event than the last one chosen. The ref also stops a
  // second click in the same tick, before the state is drawn.
  const [readingUid, setReadingUid] = useState<string | null>(null)
  const busyRef = useRef(false)
  const run = async (uid: string): Promise<void> => {
    setHasFailed(false)
    busyRef.current = true
    setReadingUid(uid)
    let picked: PickedEvent | null = null
    try {
      const found = await dispatch(
        getEventByUid({ userId, uid, asStored: true })
      ).unwrap()
      picked = pickedEvent(found?.events ?? [], uid, found?.components)
    } catch {
      // The same error as a master that is gone: shown by the page
    }
    // Once answered, the page is done: it stays busy. A failure frees it.
    if (picked) settle(picked)
    else {
      busyRef.current = false
      setReadingUid(null)
    }
    setHasFailed(!picked)
  }
  const pick = (uid: string): void => {
    if (!busyRef.current) void run(uid)
  }
  return { pick, hasFailed, readingUid }
}
