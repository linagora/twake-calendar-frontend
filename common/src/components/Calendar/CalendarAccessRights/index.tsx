import type { JSX } from 'react'
import { useAppSelector } from '@common/app/hooks'
import { PeopleSearch } from '@common/components/Attendees/PeopleSearch'
import { User } from '@common/components/Attendees/types'
import { ResourceAdmin } from '@common/components/Calendar/ResourceAdmins'
import { FieldWithLabel } from '@common/components/Event/components/FieldWithLabel'
import { stringAvatar } from '@common/components/Event/utils/eventUtils'
import { canAdministerCalendar } from '@common/features/Calendars/utils/calendarPermissions'
import { fetchUserById } from '@common/features/User/UserDao'
import { AccessRight, Calendar } from '@common/types/CalendarTypes'
import { makeDisplayName } from '@common/utils/makeDisplayName'
import { normalizeEmail } from '@common/utils/normalizeEmail'
import {
  AutocompleteRenderInputParams,
  Box,
  CircularProgress,
  IconButton,
  InputAdornment,
  TextField,
  Typography
} from '@linagora/twake-mui'
import { Avatar } from '@common/ds/Avatar/Avatar'
import HighlightOffIcon from '@mui/icons-material/HighlightOff'
import PeopleOutlineOutlinedIcon from '@mui/icons-material/PeopleOutlineOutlined'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useI18n } from 'twake-i18n'
import { AccessRightOption, AccessSelector } from './AccessSelector'

export interface UserWithAccess extends User {
  accessRight: AccessRight
}

interface CalendarAccessRightsProps {
  calendar: Calendar
  value: UserWithAccess[]
  onChange: (users: UserWithAccess[]) => void
  onInvitesLoaded: OnInvitesLoaded
}

/**
 * Reports each load of calendar.invite: the sharees resolved, and those whose
 * lookup failed (still shared on the server, though their details are unknown)
 */
export type OnInvitesLoaded = (
  users: UserWithAccess[],
  unresolved: UserInCalendar[]
) => void

export interface UserInCalendar {
  id: string
  access: AccessRight
}

interface LoadedUsers {
  loaded: UserWithAccess[]
  unresolved: UserInCalendar[]
}

function UserAccessRow({
  user,
  canEdit,
  accessRightOptions,
  onRemove,
  onChangeRight
}: {
  user: UserWithAccess
  canEdit: boolean
  accessRightOptions: AccessRightOption[]
  onRemove: (email: string) => void
  onChangeRight: (email: string, right: AccessRight) => void
}): JSX.Element {
  const { t } = useI18n()
  return (
    <Box
      key={user.email}
      className="u-flex u-flex-items-center u-flex-justify-between u-ph-half u-bdrs-4"
      sx={{
        py: 0.5,
        '&:hover': { backgroundColor: 'action.hover' }
      }}
    >
      <Box
        className="u-flex u-flex-items-center"
        sx={{ gap: 1.5, minWidth: 0 }}
      >
        <Avatar
          {...stringAvatar(user.displayName)}
          sx={{ width: 28, height: 28, fontSize: '0.875rem' }}
        />
        <Box className="u-flex u-flex-column" sx={{ minWidth: 0, gap: 0 }}>
          <Typography noWrap>{user.displayName}</Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {user.email}
          </Typography>
        </Box>
      </Box>

      <Box
        className="u-flex u-flex-items-center u-flex-shrink-0 u-flex-justify-end"
        sx={{
          gap: 0.5,
          maxWidth: '50%'
        }}
      >
        <AccessSelector
          accessRight={user.accessRight}
          setAccessRight={right => onChangeRight(user.email, right)}
          accessRightOptions={accessRightOptions}
          disabled={!canEdit}
          label={t('calendarPopover.access.userAccessRight', {
            name: user.displayName
          })}
        />
        {canEdit && (
          <IconButton
            size="small"
            aria-label={t('calendarPopover.access.removeUser', {
              name: user.displayName
            })}
            onClick={() => onRemove(user.email)}
            sx={{ color: 'text.secondary' }}
          >
            <HighlightOffIcon fontSize="small" />
          </IconButton>
        )}
      </Box>
    </Box>
  )
}

export function CalendarAccessRights({
  calendar,
  value: usersWithAccess,
  onChange,
  onInvitesLoaded
}: CalendarAccessRightsProps): JSX.Element {
  const { t } = useI18n()
  const userData = useAppSelector(state => state.user.userData)

  const isTeamCalendar = Boolean(calendar.owner?.teamCalendar)
  // A team calendar is administered by the members holding the administration
  // right, like any calendar lent with that right.
  const canEdit = canAdministerCalendar(calendar, userData ?? {})

  const ownerEmail =
    calendar.owner?.preferredEmail ?? calendar.owner?.emails?.[0] ?? ''
  const ownerName = makeDisplayName(calendar) ?? ownerEmail

  const containerRef = useRef<HTMLDivElement>(null)
  const [searchWidth, setSearchWidth] = useState<number | undefined>(undefined)
  const [accessRight, setAccessRight] = useState<AccessRight>(2)
  const [inviteLoading, setInvitesLoading] = useState(false)
  const [resourceAdmins, setResourceAdmins] = useState<UserWithAccess[]>([])
  const [adminLoading, setAdminLoading] = useState(false)

  useEffect(() => {
    if (!containerRef.current) return
    const observer = new ResizeObserver(entries => {
      for (const entry of entries) {
        setSearchWidth(entry.contentRect.width)
      }
    })
    observer.observe(containerRef.current)
    return (): void => observer.disconnect()
  }, [])

  const handleLoadUsers = useCallback(
    async (usersInCal: UserInCalendar[], cancelled: boolean) => {
      const results = await Promise.allSettled(
        usersInCal.map(async user => {
          const details = await fetchUserById(user.id)
          const email = details?.preferredEmail ?? details?.emails?.[0] ?? ''
          return {
            openpaasId: user.id,
            displayName:
              [details?.firstname, details?.lastname]
                .filter(Boolean)
                .join(' ')
                .trim() || email,
            email,
            accessRight: user.access
          } satisfies UserWithAccess
        })
      )

      if (cancelled) {
        return { loaded: [], unresolved: [] } satisfies LoadedUsers
      }

      const loaded: UserWithAccess[] = results
        .filter(r => r.status === 'fulfilled')
        .map(r => (r as PromiseFulfilledResult<UserWithAccess>).value)
        .filter(Boolean)
      const unresolved = usersInCal.filter(
        (_, index) => results[index].status === 'rejected'
      )

      return { loaded, unresolved } satisfies LoadedUsers
    },
    []
  )

  // Every load of calendar.invite is reported, an empty one too: the dialog
  // merges it with what the user changed and diffs its save against it.
  useEffect(() => {
    if (!calendar.invite?.length) {
      // a load superseded by this empty list leaves the spinner on otherwise
      setInvitesLoading(false)
      onInvitesLoaded([], [])
      return
    }

    let cancelled = false

    async function loadInvitedUsers(): Promise<void> {
      setInvitesLoading(true)
      try {
        const usersInCal = (calendar.invite
          ?.map(invite => {
            const principalId = invite.principal.split('/').pop()
            if (!principalId) return null

            return {
              id: principalId,
              access: invite.access
            }
          })
          ?.filter(
            invite =>
              !!invite &&
              !calendar.owner.administrators?.some(
                admin => admin.id === invite.id
              )
          ) || []) as UserInCalendar[]

        const { loaded, unresolved } = await handleLoadUsers(
          usersInCal,
          cancelled
        )
        // a newer load of calendar.invite has started: it supersedes this one
        if (cancelled) return

        onInvitesLoaded(loaded, unresolved)
      } finally {
        if (!cancelled) setInvitesLoading(false)
      }
    }

    void loadInvitedUsers()
    return (): void => {
      cancelled = true
    }
  }, [
    calendar.invite,
    calendar.owner.administrators,
    handleLoadUsers,
    onInvitesLoaded
  ])

  useEffect(() => {
    const isResource = calendar.owner.resource
    const resourceAdmins = calendar.owner.administrators || []
    if (!isResource || !resourceAdmins?.length) return

    let cancelled = false

    async function loadAdmins(): Promise<void> {
      try {
        setAdminLoading(true)
        const resourceAdminsWithoutOwner = resourceAdmins
          .filter(admin => admin.id !== calendar.owner._id)
          .map(admin => ({
            id: admin.id,
            access: (admin.access ?? 5) as AccessRight
          })) satisfies UserInCalendar[]
        const { loaded: admins } = await handleLoadUsers(
          resourceAdminsWithoutOwner,
          cancelled
        )

        setResourceAdmins(admins)
      } catch (error) {
        console.error(error)
      } finally {
        if (!cancelled) setAdminLoading(false)
      }
    }

    void loadAdmins()
    return (): void => {
      cancelled = true
    }
  }, [calendar.owner, handleLoadUsers, setResourceAdmins])

  const handleUserSelect = (_event: unknown, users: User[]): void => {
    const updated: UserWithAccess[] = users.map(user => {
      const existing = usersWithAccess.find(
        u => normalizeEmail(u.email) === normalizeEmail(user.email)
      )
      return existing ?? { ...user, accessRight }
    })
    onChange(updated)
  }

  const handleRemoveUser = (email: string): void => {
    onChange(
      usersWithAccess.filter(
        u => normalizeEmail(u.email) !== normalizeEmail(email)
      )
    )
  }

  const handleChangeUserRight = (email: string, right: AccessRight): void => {
    onChange(
      usersWithAccess.map(u =>
        normalizeEmail(u.email) === normalizeEmail(email)
          ? { ...u, accessRight: right }
          : u
      )
    )
  }

  const accessRightOptions: AccessRightOption[] = [
    {
      value: 2,
      label: t('calendarPopover.access.viewAllEvents'),
      description: t('calendar.rights.readDesc')
    },
    {
      value: 3,
      label: t('calendarPopover.access.editor'),
      description: t('calendar.rights.editorDesc')
    },
    {
      value: 5,
      label: t('calendarPopover.access.administrator'),
      description: t('calendar.rights.adminDesc')
    }
  ]

  return (
    <FieldWithLabel
      label={
        canEdit
          ? t('calendarPopover.access.grantAccessRights')
          : t('calendarPopover.access.accessRights')
      }
      isExpanded={false}
    >
      {canEdit && (
        <Box ref={containerRef}>
          <PeopleSearch
            selectedUsers={usersWithAccess}
            onChange={handleUserSelect}
            objectTypes={['user']}
            onToggleEventPreview={() => {}}
            customSlotProps={{
              popper: {
                anchorEl: containerRef.current,
                placement: 'bottom-start',
                sx: {
                  minWidth: searchWidth,
                  '& .MuiPaper-root': {
                    width: '100%'
                  }
                },
                modifiers: [
                  {
                    name: 'offset',
                    options: {
                      offset: [0, 8]
                    }
                  }
                ]
              }
            }}
            customRenderInput={(
              params: AutocompleteRenderInputParams,
              query: string,
              setQuery: (value: string) => void
            ) => (
              <TextField
                {...params}
                fullWidth
                autoFocus
                placeholder={t('peopleSearch.label')}
                value={query}
                inputRef={(el: HTMLInputElement | null) => {
                  const ref = params.slotProps.input?.ref
                  if (typeof ref === 'function') {
                    ref(el)
                  } else if (ref && 'current' in ref) {
                    ;(
                      ref as React.MutableRefObject<HTMLInputElement | null>
                    ).current = el
                  }
                }}
                onChange={e => setQuery(e.target.value)}
                variant="outlined"
                slotProps={{
                  input: {
                    ...params.slotProps.input,
                    startAdornment: (
                      <InputAdornment position="start">
                        <PeopleOutlineOutlinedIcon
                          sx={{ color: 'text.secondary' }}
                        />
                      </InputAdornment>
                    ),
                    endAdornment: (
                      <InputAdornment position="end">
                        <AccessSelector
                          accessRight={accessRight}
                          setAccessRight={setAccessRight}
                          accessRightOptions={accessRightOptions}
                          label={t('calendarPopover.access.newUserAccessRight')}
                        />
                      </InputAdornment>
                    )
                  },
                  htmlInput: {
                    ...params.slotProps.htmlInput,
                    sx: {
                      fontSize: '14px',
                      '&::placeholder': { fontSize: '14px' }
                    }
                  }
                }}
              />
            )}
          />
        </Box>
      )}

      <Box className="u-flex u-flex-column" sx={{ mt: 2, gap: 1 }}>
        {!isTeamCalendar && (
          <Box
            key={ownerEmail}
            className="u-flex u-flex-items-center u-flex-justify-between u-ph-half u-bdrs-4"
            sx={{
              py: 0.5,
              '&:hover': { backgroundColor: 'action.hover' }
            }}
          >
            <Box
              className="u-flex u-flex-items-center"
              sx={{
                gap: 1.5,
                minWidth: 0
              }}
            >
              <Avatar
                {...stringAvatar(ownerName)}
                sx={{ width: 28, height: 28, fontSize: '0.875rem' }}
              />
              <Box
                className="u-flex u-flex-column"
                sx={{
                  minWidth: 0,
                  gap: 0
                }}
              >
                <Typography noWrap>{ownerName}</Typography>
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  {ownerEmail}
                </Typography>
              </Box>
            </Box>

            <Box
              className="u-flex u-flex-items-center u-flex-shrink-0"
              sx={{
                gap: 0.5
              }}
            >
              <Typography variant="caption">
                {t('calendarPopover.access.owner')}
              </Typography>
            </Box>
          </Box>
        )}

        {adminLoading ? (
          <Box className="u-flex u-flex-justify-center" sx={{ mt: 2 }}>
            <CircularProgress size={24} />
          </Box>
        ) : (
          resourceAdmins.map(admin => (
            <ResourceAdmin key={admin.email} admin={admin} />
          ))
        )}

        {inviteLoading ? (
          <Box className="u-flex u-flex-justify-center" sx={{ mt: 2 }}>
            <CircularProgress size={24} />
          </Box>
        ) : (
          usersWithAccess.length > 0 &&
          usersWithAccess.map(user => (
            <UserAccessRow
              key={user.email}
              user={user}
              canEdit={canEdit}
              accessRightOptions={accessRightOptions}
              onRemove={handleRemoveUser}
              onChangeRight={handleChangeUserRight}
            />
          ))
        )}
      </Box>
    </FieldWithLabel>
  )
}
