import { userAttendee } from '@common/features/User/models/attendee'
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { FreeBusyIndicator } from './FreeBusyIndicator'
import {
  ExtendedAutocompleteRenderInputParams,
  PeopleSearch
} from './PeopleSearch'
import { User } from './types'
import { FreeBusyStatus, useAttendeesFreeBusy } from './useFreeBusy'

const attendeeToUser = (a: userAttendee, openpaasId?: string): User => ({
  email: a.cal_address,
  displayName: a.cn ?? '',
  avatarUrl: '',
  openpaasId: a.openpaasId || openpaasId || ''
})

const isContact = (u: User): boolean => u.objectType === 'contact'

function useAttendeeSearchLogic({
  attendees,
  eventUid,
  start,
  end,
  timezone
}: {
  attendees: userAttendee[]
  eventUid?: string | null
  start?: string
  end?: string
  timezone?: string
}): {
  selectedUsers: User[]
  initialEmails: Set<string>
  statusMap: Record<string, FreeBusyStatus>
  setUserIdMap: React.Dispatch<React.SetStateAction<Record<string, string>>>
  setAddedUsers: React.Dispatch<React.SetStateAction<User[]>>
} {
  const [userIdMap, setUserIdMap] = useState<Record<string, string>>({})
  const [addedUsers, setAddedUsers] = useState<User[]>([])
  const initialEmailsRef = useRef<Set<string> | null>(null)
  const [initialEmailsSet, setInitialEmailsSet] = useState<Set<string>>(
    new Set()
  )

  const prevEventUidRef = useRef<string | null | undefined>(null)

  useEffect(() => {
    const updateInitialEmailsSet = (): void => {
      // Reset when switching events
      if (prevEventUidRef.current !== eventUid) {
        initialEmailsRef.current = null
        prevEventUidRef.current = eventUid
      }

      const shouldInitializeInitialEmails =
        initialEmailsRef.current === null && !!eventUid && attendees.length > 0

      if (shouldInitializeInitialEmails) {
        initialEmailsRef.current = new Set(attendees.map(a => a.cal_address))
        setInitialEmailsSet(initialEmailsRef.current)
      }
    }
    updateInitialEmailsSet()
  }, [eventUid, attendees])

  const initialEmails = useMemo(
    () => (eventUid ? initialEmailsSet : new Set<string>()),
    [eventUid, initialEmailsSet]
  )

  const selectedUsers = useMemo(
    () => [
      ...addedUsers,
      ...attendees
        .map(a => attendeeToUser(a, userIdMap[a.cal_address]))
        .filter(a => !addedUsers.find(u => a.email === u.email))
    ],
    [addedUsers, attendees, userIdMap]
  )

  const categorization = useMemo(() => {
    const toAttendee = (u: User): { email: string; userId: string | null } => ({
      email: u.email,
      userId: u.openpaasId || userIdMap[u.email] || null
    })

    const existing = selectedUsers
      .filter(u => initialEmails.has(u.email))
      .map(toAttendee)

    const nextNew = selectedUsers
      .filter(u => !initialEmails.has(u.email) && !isContact(u))
      .map(toAttendee)

    const contacts = Object.fromEntries(
      selectedUsers
        .filter(u => !initialEmails.has(u.email) && isContact(u))
        .map(u => [u.email, 'contact' as const])
    )

    return { existing, nextNew, contacts }
  }, [selectedUsers, initialEmails, userIdMap])

  const freeBusyMap = useAttendeesFreeBusy({
    existingAttendees: categorization.existing,
    newAttendees: categorization.nextNew,
    start: start ?? '',
    end: end ?? '',
    timezone: timezone ?? '',
    eventUid,
    enabled: !!(start && end && selectedUsers.length > 0)
  })

  return {
    selectedUsers,
    initialEmails,
    statusMap: { ...freeBusyMap, ...categorization.contacts },
    setUserIdMap,
    setAddedUsers
  }
}

export const AttendeeSearch: React.FC<{
  attendees: userAttendee[]
  setAttendees: (attendees: userAttendee[]) => void
  disabled?: boolean
  inputSlot?: (params: ExtendedAutocompleteRenderInputParams) => React.ReactNode
  placeholder?: string
  label?: string
  start?: string
  end?: string
  timezone?: string
  eventUid?: string | null
  enableEmailAutocompleteAndCommit?: boolean
  /** Drawn under the field, with the availability the field has read */
  footer?: (info: {
    users: User[]
    statuses: Record<string, FreeBusyStatus>
  }) => React.ReactNode
}> = ({
  attendees,
  setAttendees,
  disabled,
  inputSlot,
  placeholder,
  label,
  start,
  end,
  timezone,
  eventUid,
  enableEmailAutocompleteAndCommit = true,
  footer
}) => {
  const {
    selectedUsers,
    initialEmails,
    statusMap,
    setUserIdMap,
    setAddedUsers
  } = useAttendeeSearchLogic({ attendees, eventUid, start, end, timezone })

  const handleOnChange = (
    _event: React.SyntheticEvent,
    value: User[]
  ): void => {
    setUserIdMap(prev => {
      const next = { ...prev }
      value.forEach(u => {
        if (u.openpaasId && u.email) next[u.email] = u.openpaasId
      })
      return next
    })
    setAddedUsers(value.filter(u => !initialEmails.has(u.email)))
    setAttendees(
      value.map(
        u =>
          new userAttendee({
            openpaasId: u.openpaasId,
            cal_address: u.email,
            cn: u.displayName
          })
      )
    )
  }

  return (
    <>
      <PeopleSearch
        selectedUsers={selectedUsers}
        showCurrentUser
        objectTypes={['user', 'contact']}
        disabled={disabled}
        inputSlot={inputSlot}
        placeholder={placeholder}
        label={label}
        getChipIcon={(user): React.JSX.Element =>
          start && end ? (
            <FreeBusyIndicator status={statusMap[user.email] ?? 'unknown'} />
          ) : (
            <></>
          )
        }
        onChange={handleOnChange}
        freeSolo
        enableEmailAutocompleteAndCommit={enableEmailAutocompleteAndCommit}
        showWarningOnDuplicate
      />
      {footer?.({ users: selectedUsers, statuses: statusMap })}
    </>
  )
}

export default AttendeeSearch
