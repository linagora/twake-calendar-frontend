import { useAppDispatch, useAppSelector } from '@common/app/hooks'
import { ResponsiveDialog } from '@common/components/Dialog'
import { ErrorSnackbar } from '@common/components/Error/ErrorSnackbar'
import { SnackbarAlert } from '@common/components/Loading/SnackBarAlert'
import {
  createCalendarAsync,
  getCalendarsList,
  importEventFromFile,
  patchACLCalendar,
  patchCalendar,
  updateDelegationCalendar
} from '@common/features/Calendars/CalendarSlice'
import {
  canAdministerCalendar,
  canWriteToCalendar
} from '@common/features/Calendars/utils/calendarPermissions'
import { useNewCalendarVisibility } from '@common/features/User/domainSettings'
import { Calendar } from '@common/types/CalendarTypes'
import { accessRightToDavProp } from '@common/utils/accessRightToDavProp'
import { defaultColors } from '@common/utils/defaultColors'
import { makeDisplayName } from '@common/utils/makeDisplayName'
import { renameDefault } from '@common/utils/renameDefault'
import { Button, Tab, Tabs } from '@linagora/twake-mui'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useI18n } from 'twake-i18n'
import { AccessTab } from './AccessTab'
import { OnInvitesLoaded, UserWithAccess } from './CalendarAccessRights'
import {
  mergeLoadedInvites,
  withUnresolvedFrom
} from './CalendarAccessRights/mergeLoadedInvites'
import { ImportTab } from './ImportTab'
import { SettingsTab } from './SettingsTab'

function CalendarPopover({
  open,
  onClose,
  onCalendarCreated,
  calendar,
  initialTab = 'settings'
}: {
  open: boolean
  onClose: (
    event: object | null,
    reason: 'backdropClick' | 'escapeKeyDown'
  ) => void
  onCalendarCreated?: (calId: string) => void
  calendar?: Calendar
  /** Tab shown on open, e.g. 'access' to share the calendar */
  initialTab?: 'settings' | 'access'
}) {
  const { t } = useI18n()
  const dispatch = useAppDispatch()
  const userData = useAppSelector(state => state.user.userData) ?? {}
  const calendars = useAppSelector(state => state.calendars.list)
  const canManageInvites = calendar
    ? canAdministerCalendar(calendar, userData)
    : true
  // The default calendar is stored as '#default': show the name used by the
  // rest of the UI, and keep '#default' on save unless the user renames it.
  const displayedName = calendar
    ? renameDefault(
        calendar.name,
        makeDisplayName(calendar) ?? '',
        t,
        userData.openpaasId === calendar.id.split('/')[0]
      )
    : ''
  // Importing writes events: any write right on the calendar is enough, whether
  // it comes from owning it or from a delegation.
  const canImport =
    !calendar || canWriteToCalendar(calendar, userData.openpaasId ?? '')
  const newCalendarVisibility = useNewCalendarVisibility()

  // existing calendar params
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [color, setColor] = useState<Record<string, string>>(defaultColors[0])
  const [visibility, setVisibility] = useState<'private' | 'public'>(
    newCalendarVisibility
  )

  // access tab state
  const [usersWithAccess, setUsersWithAccess] = useState<UserWithAccess[]>([])

  // Snapshot of the invitee list as loaded from calendar.invite on open.
  // Used to diff on save: what changed vs what was removed.
  const initialUsersRef = useRef<UserWithAccess[]>([])

  // import tab state
  const [tab, setTab] = useState<'settings' | 'access' | 'import'>('settings')
  const [importedContent, setImportedContent] = useState<File | null>(null)
  const [importTarget, setImportTarget] = useState('new')

  // new calendar params (for import new)
  const [newCalName, setNewCalName] = useState('')
  const [newCalDescription, setNewCalDescription] = useState('')
  const [newCalColor, setNewCalColor] = useState(defaultColors[0])
  const [newCalVisibility, setNewCalVisibility] = useState<
    'public' | 'private'
  >(newCalendarVisibility)

  useEffect(() => {
    if (!open) return
    const fillCalendarData = () => {
      if (calendar) {
        setName(displayedName)
        setDescription(calendar.description ?? '')
        setColor(calendar.color ?? defaultColors[0])
        setVisibility(calendar.visibility ?? 'public')
        setImportTarget(calendar.id ?? 'new')
      } else {
        setName('')
        setDescription('')
        setColor(defaultColors[0])
        setVisibility(newCalendarVisibility)
        setImportTarget('new')
      }
      setNewCalVisibility(newCalendarVisibility)
    }
    fillCalendarData()
  }, [calendar, open, displayedName, newCalendarVisibility])

  // The Access edits are dropped only when the dialog opens or shows another
  // calendar: a new copy of the same calendar is merged by handleInvitesLoaded.
  const calendarId = calendar?.id
  useEffect(() => {
    if (!open) return
    setUsersWithAccess([])
    initialUsersRef.current = []
  }, [open, calendarId])

  useEffect(() => {
    if (open) setTab(initialTab)
  }, [open, initialTab])

  const handleUsersWithAccessChange = useCallback((users: UserWithAccess[]) => {
    setUsersWithAccess(users)
  }, [])

  // Each load of calendar.invite becomes the new base of the save diff, and
  // is merged with the changes made in the dialog: a share revoked or changed
  // elsewhere in the meantime is not put back by a stale list.
  // A sharee whose lookup failed is still shared: it keeps its entry of the
  // previous load, so that removing it in the dialog is still saved.
  const handleInvitesLoaded = useCallback<OnInvitesLoaded>(
    (resolved, unresolved) => {
      const previousLoad = initialUsersRef.current
      const loaded = [
        ...resolved,
        ...withUnresolvedFrom(previousLoad, unresolved)
      ]
      initialUsersRef.current = loaded
      setUsersWithAccess(current =>
        mergeLoadedInvites(current, previousLoad, loaded)
      )
    },
    []
  )

  const [saveError, setSaveError] = useState('')
  const [accessSavedOpen, setAccessSavedOpen] = useState(false)

  const updateCalendar = async (calId: string, calLink: string) => {
    const newName =
      name.trim() === displayedName ? (calendar?.name ?? '') : name.trim()
    const nameChanged = newName !== calendar?.name
    const descChanged = description.trim() !== (calendar?.description ?? '')
    const colorChanged =
      JSON.stringify(color) !==
      JSON.stringify(calendar?.color ?? defaultColors[0])

    if (nameChanged || descChanged || colorChanged) {
      await dispatch(
        patchCalendar({
          calId,
          calLink,
          patch: { name: newName, desc: description.trim(), color }
        })
      ).unwrap()
    }
    if (canManageInvites && visibility !== calendar?.visibility) {
      await dispatch(
        patchACLCalendar({
          calId,
          calLink,
          request: visibility === 'public' ? '{DAV:}read' : ''
        })
      ).unwrap()
    }
  }

  async function updateCalendarInvites(
    calLink: string,
    initialUsers: UserWithAccess[]
  ) {
    const normaliseEmail = (u: UserWithAccess) =>
      u.email?.trim().toLowerCase() ?? ''

    const initialMap = new Map(
      initialUsers
        .filter(u => !!normaliseEmail(u))
        .map(u => [normaliseEmail(u), u])
    )

    const currentMap = new Map(
      usersWithAccess
        .filter(u => !!normaliseEmail(u))
        .map(u => [normaliseEmail(u), u])
    )

    // The server applies each entry of `set` as a grant, it is no full list:
    // send only the sharees added or whose right changed in the dialog, so
    // that a share revoked elsewhere is not granted again.
    const set = usersWithAccess
      .filter(u => {
        const email = normaliseEmail(u)
        if (!email) return false
        const initial = initialMap.get(email)
        return !initial || initial.accessRight !== u.accessRight
      })
      .map(u => ({
        'dav:href': `mailto:${normaliseEmail(u)}`,
        [accessRightToDavProp(u.accessRight)]: true
      }))

    const remove = initialUsers
      .filter(u => !!normaliseEmail(u) && !currentMap.has(normaliseEmail(u)))
      .map(u => ({ 'dav:href': `mailto:${normaliseEmail(u)}` }))

    if ((!set.length && !remove.length) || !canManageInvites) return false

    await dispatch(
      updateDelegationCalendar({
        calId: calendar?.id ?? '',
        calLink,
        share: { set, remove }
      })
    ).unwrap()
    // The Access tab is built from calendar.invite: reload the list so that it
    // shows the saved shares, as no live update follows a share posted to the
    // administrator's copy of a resource calendar.
    void dispatch(getCalendarsList())
    return true
  }

  const createCalendar = async (
    calId: string,
    name: string,
    desc: string,
    color: Record<string, string>,
    visibility: string
  ) => {
    const created = await dispatch(
      createCalendarAsync({
        name: name.trim(),
        desc: desc.trim(),
        color: color,
        userData,
        calId
      })
    )
      .unwrap()
      .then(
        () => true,
        () => false
      )
    if (created) {
      onCalendarCreated?.(`${userData.openpaasId}/${calId}`)
    }
    dispatch(
      patchACLCalendar({
        calId: `${userData.openpaasId}/${calId}`,
        calLink: `/calendars/${userData.openpaasId}/${calId}.json`,
        request: visibility === 'public' ? '{DAV:}read' : ''
      })
    )
  }

  const handleSave = async () => {
    if (!name.trim()) return
    if (calendar) {
      // Snapshot before any await: handleClose resets the ref immediately after
      // calling handleSave(), so we must read it synchronously here.
      const initialUsersSnapshot = [...initialUsersRef.current]
      try {
        await updateCalendar(calendar.id, calendar.link)
        const sharingUpdated = await updateCalendarInvites(
          calendar.link,
          initialUsersSnapshot
        )
        if (sharingUpdated) setAccessSavedOpen(true)
      } catch {
        setSaveError(t('error.title'))
        return
      }
    } else {
      createCalendar(crypto.randomUUID(), name, description, color, visibility)
    }
  }

  const handleImport = async () => {
    if (importTarget === 'new') {
      const calId = crypto.randomUUID()
      if (newCalName.trim()) {
        await createCalendar(
          calId,
          newCalName,
          newCalDescription,
          newCalColor,
          newCalVisibility
        )
        if (importedContent) {
          dispatch(
            importEventFromFile({
              calLink: `/calendars/${userData.openpaasId}/${calId}.json`,
              file: importedContent
            })
          )
        }
      }
    } else {
      if (importedContent) {
        dispatch(
          importEventFromFile({
            calLink: calendars[importTarget].link,
            file: importedContent
          })
        )
      }
    }
    handleClose({}, 'backdropClick')
  }

  const handleClose = (
    e: object | null,
    reason: 'backdropClick' | 'escapeKeyDown' | 'cancel'
  ): void => {
    if (reason !== 'cancel') {
      handleSave()
      onClose(e, reason)
    } else {
      onClose(e, 'backdropClick')
    }
    setName('')
    setDescription('')
    setColor(defaultColors[0])
    setTab('settings')
    setVisibility(newCalendarVisibility)
    setImportTarget('new')
    setImportedContent(null)
    setUsersWithAccess([])
    initialUsersRef.current = []
    setSaveError('')
    setNewCalName('')
    setNewCalDescription('')
    setNewCalColor(defaultColors[0])
    setNewCalVisibility(newCalendarVisibility)
  }

  return (
    <>
      <ResponsiveDialog
        open={open}
        onClose={() => handleClose({}, 'backdropClick')}
        // the header holds the tabs, not a title: neither names the dialog,
        // and the header is no heading
        ariaLabel={displayedName || t('calendarPopover.tabs.addNew')}
        dialogTitleProps={{ component: 'div' }}
        title={
          <Tabs value={tab} onChange={(_e, v) => setTab(v)}>
            <Tab
              value="settings"
              label={
                calendar
                  ? t('calendarPopover.tabs.settings')
                  : t('calendarPopover.tabs.addNew')
              }
            />
            {calendar && (
              <Tab value="access" label={t('calendarPopover.tabs.access')} />
            )}
            {canImport && (
              <Tab value="import" label={t('calendarPopover.tabs.import')} />
            )}
          </Tabs>
        }
        actions={
          <>
            <Button
              variant="outlined"
              color="secondary"
              onClick={() => handleClose({}, 'cancel')}
            >
              {t('common.cancel')}
            </Button>
            <Button
              disabled={tab === 'import' ? !importedContent : !name.trim()}
              variant="contained"
              onClick={
                tab === 'import'
                  ? handleImport
                  : () => handleClose({}, 'backdropClick')
              }
            >
              {tab === 'import'
                ? t('actions.import')
                : calendar
                  ? t('actions.save')
                  : t('actions.create')}
            </Button>
          </>
        }
      >
        {tab === 'import' && (
          <ImportTab
            importTarget={importTarget}
            setImportTarget={setImportTarget}
            setImportedContent={setImportedContent}
            userId={userData.openpaasId ?? ''}
            newCalParams={{
              name: newCalName,
              setName: setNewCalName,
              description: newCalDescription,
              setDescription: setNewCalDescription,
              color: newCalColor,
              setColor: setNewCalColor,
              visibility: newCalVisibility,
              setVisibility: setNewCalVisibility
            }}
          />
        )}
        {tab === 'settings' && (
          <SettingsTab
            name={name}
            setName={setName}
            description={description}
            setDescription={setDescription}
            color={color}
            setColor={setColor}
            visibility={visibility}
            setVisibility={setVisibility}
            calendar={calendar}
            autoFocusName={!calendar}
          />
        )}
        {tab === 'access' && calendar && (
          <AccessTab
            calendar={calendar}
            usersWithAccess={usersWithAccess}
            onUsersWithAccessChange={handleUsersWithAccessChange}
            onInvitesLoaded={handleInvitesLoaded}
          />
        )}
        <ErrorSnackbar error={saveError} type="calendar" />
      </ResponsiveDialog>
      {/* outside the dialog: the save ends after the dialog has closed */}
      <SnackbarAlert
        open={accessSavedOpen}
        setOpen={setAccessSavedOpen}
        message={t('calendar.accessSaved')}
        autoHideDuration={4000}
      />
    </>
  )
}

export default CalendarPopover
