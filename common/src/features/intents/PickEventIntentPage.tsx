import { useAppDispatch, useAppSelector } from '@common/app/hooks'
import type { RootState } from '@common/app/store'
import { formatDate } from '@common/components/EventPreview/utils/formatDate'
import { Loading } from '@common/components/Loading/Loading'
import { getEventByUid } from '@common/features/Calendars/CalendarSlice'
import type { CalendarEvent } from '@common/types/EventsTypes'
import { extractCalendarOwnerId } from '@common/utils/extractEventBaseUuid'
import { browserDefaultTimeZone } from '@common/utils/timezone'
import {
  Alert,
  IconButton,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  Stack,
  TextField,
  Typography
} from '@linagora/twake-mui'
import CloseIcon from '@mui/icons-material/Close'
import RepeatIcon from '@mui/icons-material/Repeat'
import type { IntentServiceAPI } from 'cozy-interapp'
import type { JSX } from 'react'
import { useEffect, useRef, useState } from 'react'
import { useStore } from 'react-redux'
import { useI18n } from 'twake-i18n'
import { IntentFrame, useNotifyShown, useSettle } from './IntentFrame'
import {
  comingEvents,
  fetchComingEvents,
  pickedEvent,
  uidOf,
  type PickedEvent
} from './pickEventIntent'

type Coming =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'loaded'; events: CalendarEvent[] }

/**
 * Loads, once, the events still to come of the calendars the user owns
 * (pickEventIntent.ts). In an Effect, as it talks to the calendar server;
 * the cleanup aborts the request, so that StrictMode's second run is the
 * one that counts. The store is read, never watched: a change of it must
 * not reload the list under the user's hands. Used by PickEventIntentPage.
 */
function useComingEvents(): Coming {
  const store = useStore<RootState>()
  const [coming, setComing] = useState<Coming>({ status: 'loading' })
  useEffect(() => {
    const controller = new AbortController()
    const { calendars, user, settings } = store.getState()
    const timeZone = settings.timeZone ?? browserDefaultTimeZone
    const userId = user.userData?.openpaasId ?? ''
    const own = Object.values(calendars.list).filter(
      cal => extractCalendarOwnerId(cal.id) === userId
    )
    fetchComingEvents(own, controller.signal, timeZone)
      .then(events =>
        setComing({
          status: 'loaded',
          events: comingEvents(events, Date.now(), timeZone)
        })
      )
      .catch(() => {
        if (!controller.signal.aborted) setComing({ status: 'failed' })
      })
    return (): void => controller.abort()
  }, [store])
  return coming
}

/**
 * Reads the series of the UID as stored (its master, which the list does not
 * hold), once the user chose it, and gives the client its result. A failed
 * read, or a master that is cancelled or gone, shows an error and answers
 * nothing: the user may choose again.
 */
function usePick(settle: (result: PickedEvent | null) => void): {
  pick: (uid: string) => void
  hasFailed: boolean
  isBusy: boolean
} {
  const dispatch = useAppDispatch()
  const userId = useAppSelector(state => state.user.userData?.openpaasId) ?? ''
  const [hasFailed, setHasFailed] = useState(false)
  // While an event is read, other choices do nothing: a slow read must not
  // answer another event than the last one chosen. The ref also stops a
  // second click in the same tick, before the state is drawn.
  const [isBusy, setIsBusy] = useState(false)
  const busyRef = useRef(false)
  const run = async (uid: string): Promise<void> => {
    setHasFailed(false)
    busyRef.current = true
    setIsBusy(true)
    let picked: PickedEvent | null = null
    try {
      const found = await dispatch(
        getEventByUid({ userId, uid, asStored: true })
      ).unwrap()
      picked = pickedEvent(found?.events ?? [], uid, found?.components)
    } catch {
      // The same error as a master that is gone: shown below
    }
    // Once answered, the page is done: it stays busy. A failure frees it.
    if (picked) settle(picked)
    else {
      busyRef.current = false
      setIsBusy(false)
    }
    setHasFailed(!picked)
  }
  const pick = (uid: string): void => {
    if (!busyRef.current) void run(uid)
  }
  return { pick, hasFailed, isBusy }
}

/**
 * The events to choose from as a list, or the message that there is none
 * (`isEmpty`: the user has no coming event, else none matches the search).
 * Used by PickEventIntentPage.
 */
function EventChoices({
  events,
  isEmpty,
  title,
  timezone,
  isBusy,
  onPick
}: {
  events: CalendarEvent[]
  isEmpty: boolean
  title: string
  timezone: string
  isBusy: boolean
  onPick: (uid: string) => void
}): JSX.Element {
  const { t } = useI18n()
  if (events.length === 0) {
    return (
      <Typography role="status" sx={{ textAlign: 'center' }}>
        {t(isEmpty ? 'event.noEventsToDisplay' : 'search.noResults')}
      </Typography>
    )
  }
  return (
    <List
      aria-label={title}
      aria-busy={isBusy}
      disablePadding
      sx={{ opacity: isBusy ? 0.6 : 1 }}
    >
      {events.map(event => (
        <ListItem key={event.uid} disablePadding>
          {/* ellipsis={false} is on the row: ListItemButton clones its ListItemText
              child with its own ellipsis (true by default), which wins over the child's prop */}
          <ListItemButton ellipsis={false} onClick={() => onPick(uidOf(event))}>
            <ListItemText
              sx={{ overflowWrap: 'anywhere' }}
              primary={event.title || t('event.untitled')}
              secondary={formatDate(event.start, t, timezone, event.allday)}
            />
            {event.recurrenceId && (
              <RepeatIcon
                fontSize="small"
                titleAccess={t('eventPreview.recurrentEvent')}
              />
            )}
          </ListItemButton>
        </ListItem>
      ))}
    </List>
  )
}

export interface PickEventIntentPageProps {
  service: IntentServiceAPI
}

/**
 * The events still to come of the user, with a search on their title, alone
 * in the frame of the intent `PICK io.cozy.calendar.events`, drawn in the
 * page (IntentFrame). Choosing one gives the client the event as CREATE does,
 * plus its recurrence (PickedEvent); closed, the client gets null. Nothing is
 * written to the server. Used by IntentPage.
 */
export function PickEventIntentPage({
  service
}: PickEventIntentPageProps): JSX.Element {
  const { t } = useI18n()
  const timezone =
    useAppSelector(state => state.settings.timeZone) ?? browserDefaultTimeZone
  const coming = useComingEvents()
  const settle = useSettle<PickedEvent>(service)
  const { pick, hasFailed, isBusy } = usePick(settle)
  const [search, setSearch] = useState('')
  useNotifyShown(service, coming.status !== 'loading')

  if (coming.status === 'loading') return <Loading />

  const events = coming.status === 'loaded' ? coming.events : []
  const query = search.trim().toLowerCase()
  const shown = events.filter(event =>
    (event.title ?? '').toLowerCase().includes(query)
  )
  const title = t('intents.pick.title')

  return (
    <IntentFrame service={service}>
      <Stack spacing={2} sx={{ p: 3 }}>
        <Stack direction="row" sx={{ alignItems: 'center' }}>
          <Typography variant="h5" component="h1" sx={{ flexGrow: 1 }}>
            {title}
          </Typography>
          <IconButton
            size="small"
            aria-label={t('actions.close')}
            onClick={() => settle(null)}
          >
            <CloseIcon />
          </IconButton>
        </Stack>
        {coming.status === 'failed' && (
          <Alert severity="error">{t('error.loadEventsFailed')}</Alert>
        )}
        {hasFailed && (
          <Alert severity="error">{t('error.cannotLoadEvent')}</Alert>
        )}
        {events.length > 0 && (
          <TextField
            type="search"
            size="small"
            value={search}
            onChange={event => setSearch(event.target.value)}
            placeholder={t('common.search')}
            slotProps={{ htmlInput: { 'aria-label': t('common.search') } }}
          />
        )}
        {coming.status === 'loaded' && (
          <EventChoices
            events={shown}
            isEmpty={events.length === 0}
            title={title}
            timezone={timezone}
            isBusy={isBusy}
            onPick={pick}
          />
        )}
      </Stack>
    </IntentFrame>
  )
}
