import type { JSX } from 'react'
import { useAppDispatch, useAppSelector } from '@common/app/hooks'
import { User } from '@common/components/Attendees/types'
import { CALENDAR_VIEWS } from '@common/components/Calendar/utils/constants'
import {
  DisplayedPeriod,
  formatPeriodLabel
} from '@common/components/Menubar/periodLabel'
import { NavigationControls } from '@common/components/Menubar/components/NavigationControls'
import {
  EMBED_CALENDAR_PREFIX,
  useEmbeddedCalendarId,
  useEmbeddedEventUid
} from '@common/features/Embed/embeddedCalendar'
import {
  reportListScrollToTwakeSpace,
  twakeSpace
} from '@common/features/Embed/twakeSpace'
import { embedRoute } from '@linagora/twake-embed'
import { Button, GlobalStyles, Stack, Typography } from '@linagora/twake-mui'
import type { CalendarApi } from '@fullcalendar/react'
import AddIcon from '@mui/icons-material/Add'
import { useEffect, useMemo, useRef, useState } from 'react'
import { replace } from 'redux-first-history'
import { useScreenSizeDetection } from '@common/useScreenSizeDetection'
import { useI18n } from 'twake-i18n'
import CalendarController, { CalendarControllerRef } from './CalendarController'

const NO_USERS: User[] = []
const noop = (): void => {}

/**
 * The team calendar of a space, as TwakeSpace frames it in the Calendar tab
 * of the space: the events of that calendar as a list, without the bar and
 * the sidebar of the application.
 */
export function EmbeddedCalendar(): JSX.Element {
  return (
    <>
      <GlobalStyles
        styles={theme => ({
          body: { backgroundColor: theme.vars.palette.background.paper }
        })}
      />
      <EmbeddedCalendarContent />
    </>
  )
}

function EmbeddedCalendarContent(): JSX.Element | null {
  const { t } = useI18n()
  const calendarId = useEmbeddedCalendarId()
  const isSignedIn = useAppSelector(state => Boolean(state.user.tokens))
  const pending = useAppSelector(state => state.calendars.pending)
  const isMember = useAppSelector(state =>
    Boolean(calendarId && state.calendars.list[calendarId])
  )

  if (!isSignedIn) return null

  if (!isMember || !calendarId) {
    // Loading the calendars. Once the calendar is known, pending only means
    // that events are loading: the view stays, or it would load them again.
    if (pending) return null
    return (
      <Stack
        sx={{
          alignItems: 'center',
          justifyContent: 'center',
          // under the Twake bar, when the embed is opened outside a frame
          height: 'calc(100vh - var(--twake-bar-height, 0px))'
        }}
      >
        <Typography>{t('embed.calendarUnavailable')}</Typography>
      </Stack>
    )
  }

  return <TeamCalendar calendarId={calendarId} />
}

// The month of the team calendar, for a member of it
function TeamCalendar({ calendarId }: { calendarId: string }): JSX.Element {
  const { t } = useI18n()
  const calendarRef = useRef<CalendarApi | null>(null)
  const controllerRef = useRef<CalendarControllerRef | null>(null)
  const calendarElRef = useRef<HTMLDivElement | null>(null)
  const selectedCalendars = useMemo(() => [calendarId], [calendarId])

  const dispatch = useAppDispatch()
  const eventUid = useEmbeddedEventUid()
  const { isTooSmall, isTablet } = useScreenSizeDetection()

  const [currentDate, setCurrentDate] = useState(new Date())
  const [displayedPeriod, setDisplayedPeriod] = useState<DisplayedPeriod>()

  // TwakeSpace keeps a scroll for the space it was reported in: the list is
  // reported again for the team calendar of another space
  useEffect(
    () =>
      twakeSpace && calendarElRef.current
        ? reportListScrollToTwakeSpace(twakeSpace, calendarElRef.current)
        : undefined,
    [calendarId]
  )

  // Back to the calendar once the event's preview closes: the report of the
  // new URL brings TwakeSpace's address along, and a click on the same card
  // opens the event again
  const closeEvent = (): void => {
    if (eventUid) {
      dispatch(
        replace(embedRoute(EMBED_CALENDAR_PREFIX, calendarId.split('/')[0]))
      )
    }
  }

  return (
    <div className="App isEmbedded">
      <main className="main-layout">
        <div className="calendar" ref={calendarElRef}>
          <header className="menubar">
            <div className="left-menu">
              <div className="menu-items">
                <NavigationControls
                  currentView={CALENDAR_VIEWS.listMonth}
                  onNavigate={action => calendarRef.current?.[action]()}
                />
              </div>
              <div className="menu-items">
                <Typography variant="h5">
                  {formatPeriodLabel(displayedPeriod, currentDate, t)}
                </Typography>
              </div>
            </div>
            {/* the floating Create button stands for it on a phone or a
            tablet, where it would not fit next to the month */}
            {!isTooSmall && !isTablet && (
              <Button
                variant="contained"
                startIcon={<AddIcon />}
                onClick={() => controllerRef.current?.handleCreateEvent()}
              >
                {t('event.createEvent')}
              </Button>
            )}
          </header>
          <CalendarController
            calendarRef={calendarRef}
            controllerRef={controllerRef}
            currentDate={currentDate}
            currentView={CALENDAR_VIEWS.listMonth}
            setCurrentView={noop}
            selectedCalendars={selectedCalendars}
            setSelectedCalendars={noop}
            tempUsers={NO_USERS}
            setTempUsers={noop}
            selectedMiniDate={null}
            setSelectedMiniDate={noop}
            onDateChange={setCurrentDate}
            onPeriodChange={setDisplayedPeriod}
            onViewChange={noop}
            eventUid={eventUid}
            eventCalendarId={calendarId}
            onCloseEvent={closeEvent}
          />
        </div>
      </main>
    </div>
  )
}
