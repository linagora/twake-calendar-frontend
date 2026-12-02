import { CALENDAR_VIEWS } from '@common/components/Calendar/utils/constants'
import {
  Box,
  Card,
  CardContent,
  CardHeader,
  Typography,
  useTheme
} from '@linagora/twake-mui'
import { Avatar } from '@common/ds/Avatar/Avatar'
import React, { useRef } from 'react'
import { useAppSelector } from '@common/app/hooks'
import { stringAvatar } from '@common/components/Event/utils/eventUtils'
import { MIN_TEXT_CONTRAST } from '@common/utils/colorContrast'
import { ErrorEventChip } from './ErrorEventChip'
import {
  DisplayedIcons,
  EventChipProps,
  getBestColor,
  getEffectiveColor,
  getCardStyle,
  getEventDuration,
  getEventTimes,
  getTitleStyle,
  IconDisplayConfig,
  useCompactMode,
  useSchemeBackground
} from './EventChipUtils'
import { userAttendee } from '@common/features/User/models/attendee'
import { getCalendarOwnerAttendee } from '@common/utils/getCalendarOwnerAttendee'
import { EventDescriptionBuilder } from '@common/utils/EventDescriptionBuilder'
import { BookingLinkEventChip } from './BookingLinkEventChip'
import { EventHoverPreview } from './EventHoverPreview'
import { calendarLabel } from '@common/components/Event/utils/eventAccessibleLabel'
import { formatDate } from '@common/components/EventPreview/utils/formatDate'
import { formatEnd } from '@common/components/EventPreview/utils/formatEnd'
import { useI18n } from 'twake-i18n'

const PRIVATE_CLASSIFICATIONS = ['PRIVATE', 'CONFIDENTIAL']

export const EVENT_DURATION = {
  SHORT: 15,
  MEDIUM: 30,
  LONG: 60
} as const

export const EventChip: React.FC<EventChipProps> = ({ arg, errorHandler }) => {
  const cardRef = useRef<HTMLDivElement>(null)
  const showCompact = useCompactMode(cardRef)
  const theme = useTheme()
  const paperBackground = useSchemeBackground('paper')

  const calendars = useAppSelector(state => state.calendars.list)
  const tempcalendars = useAppSelector(state => state.calendars.templist)
  const user = useAppSelector(state => state.user.userData)
  const { t } = useI18n()

  const event = arg.event
  const props = event._def.extendedProps
  const {
    calId,
    temp,
    attendee: attendees = [],
    class: classification,
    colors,
    bookingLinkPublicId
  } = props

  const bookingLinks = useAppSelector(state => state.bookingLinks.list)
  const bookingLinkColor = bookingLinks?.find(
    bl => bl.publicId === bookingLinkPublicId
  )?.color

  // ponytail: strip the invisible video-conference footer (visio join link +
  // "do not edit" block) so it doesn't leak into the grid preview.
  const displayDescription = props.description
    ? new EventDescriptionBuilder(props.description)
        .removeFooter()
        .buildPlainText()
    : ''

  try {
    // Check if this is a booking link event
    const isBookingLink = props.isBookingLink as boolean | undefined

    // Delegate to BookingLinkEventChip for booking link events
    if (isBookingLink) {
      return (
        <BookingLinkEventChip
          arg={arg}
          calendars={calendars}
          tempcalendars={tempcalendars}
          errorHandler={errorHandler}
        />
      )
    }

    // Calendar validation
    const calendarsSource = temp ? tempcalendars : calendars
    const calendar = calendarsSource[calId as string]
    if (!calendar) return null

    // Event properties
    const isPrivate = PRIVATE_CLASSIFICATIONS.includes(classification as string)
    const organizer = props.organizer as
      { cn?: string; cal_address?: string } | undefined

    // Determine owner attendee
    const ownerAttendee = getCalendarOwnerAttendee(
      calendar,
      attendees as userAttendee[],
      organizer
    )

    // Presentation trick: if owner is not an attendee (e.g. created from external app like Apple Calendar),
    // treat them as ACCEPTED to show the event filled rather than blank.
    const displayPartstat = ownerAttendee?.partstat || 'ACCEPTED'

    // Color and contrast logic
    const effectiveColor = getEffectiveColor(
      theme,
      calendar,
      colors as Record<string, string> | string | undefined,
      bookingLinkColor
    )
    // getCardStyle paints the chips awaiting an answer white in both schemes
    const chipBackground =
      displayPartstat === 'NEEDS-ACTION' ? '#fff' : paperBackground
    const bestColor = getBestColor(effectiveColor, chipBackground)
    // The title and the start time are text: they need more contrast than the
    // border
    const textColor = getBestColor(
      effectiveColor,
      chipBackground,
      MIN_TEXT_CONTRAST
    )

    // Icon display configuration
    const IconDisplayed: IconDisplayConfig = {
      declined: ownerAttendee?.partstat === 'DECLINED',
      tentative: ownerAttendee?.partstat === 'TENTATIVE',
      needAction: ownerAttendee?.partstat === 'NEEDS-ACTION',
      private: isPrivate
    }

    // View and time calculations
    const isMonthView = arg.view.type === CALENDAR_VIEWS.dayGridMonth
    const timeZone = arg.view.calendar?.getOption('timeZone') || 'UTC'
    const { startTime, endTime } = getEventTimes(event, timeZone)
    const eventLength = getEventDuration(event)

    const isMoreThan15 = eventLength > EVENT_DURATION.SHORT
    const isMoreThan30 = eventLength > EVENT_DURATION.MEDIUM
    const isMoreThan60 = eventLength > EVENT_DURATION.LONG

    // Style calculation
    const titleStyle = getTitleStyle(
      textColor,
      displayPartstat,
      effectiveColor,
      isPrivate
    )

    const cardStyle = getCardStyle(
      bestColor,
      eventLength,
      displayPartstat,
      effectiveColor,
      isPrivate
    )

    // Organizer avatar
    const OrganizerAvatar = organizer
      ? stringAvatar(organizer.cn ?? organizer.cal_address ?? '')
      : { color: undefined, children: null }

    // All-day dates are YYYY-MM-DD strings, as formatDate expects
    const previewStart = event.allDay ? event.startStr : (event.start ?? '')
    const previewEnd = event.allDay ? event.endStr : event.end
    const previewEndLabel = previewEnd
      ? formatEnd({
          start: previewStart,
          end: previewEnd,
          t,
          timeZone,
          allday: event.allDay
        })
      : null
    const previewStartLabel = formatDate(
      previewStart,
      t,
      timeZone,
      event.allDay
    )
    // Same rule as the event preview: a private event of someone else's
    // calendar shows no details
    const showDetails =
      !isPrivate || !!calendar.owner?.emails?.includes(user?.email ?? '')

    const chip = (
      <Card
        variant="outlined"
        style={{
          ...cardStyle,
          ...(!isMoreThan15 || isMonthView ? { height: 'auto' } : {}),
          ...(!isMoreThan15 && !isMonthView
            ? { transform: 'translateY(2px)' }
            : {})
        }}
        ref={cardRef}
        data-testid={`event-card-${event._def.extendedProps.uid}`}
      >
        <CardHeader
          sx={{
            py: '0px',
            px: '0px',
            '& .MuiCardHeader-content': {
              overflow: 'hidden'
            }
          }}
          title={
            showCompact ? (
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  width: '100%'
                }}
              >
                {DisplayedIcons(IconDisplayed, titleStyle.color)}
                <Typography variant="body2" style={titleStyle}>
                  {event.title}
                </Typography>
              </Box>
            ) : (
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  width: '100%'
                }}
              >
                <Box
                  sx={{ display: 'flex', alignItems: 'center', minWidth: 0 }}
                >
                  {(!isMoreThan30 || isMonthView) &&
                    !event._def.extendedProps.allday && (
                      <Typography
                        variant="body2"
                        className="compactStartTime"
                        style={{
                          ...titleStyle,
                          textDecoration: 'none',
                          overflow: 'visible',
                          opacity: '70%',
                          letterSpacing: '0%',
                          fontSize: '10px',
                          marginRight: '4px'
                        }}
                      >
                        {startTime}
                      </Typography>
                    )}
                  {DisplayedIcons(IconDisplayed, titleStyle.color)}
                  <Typography variant="body2" noWrap style={titleStyle}>
                    {event.title}
                  </Typography>
                </Box>
              </Box>
            )
          }
          subheader={
            isMoreThan30 &&
            !isMonthView &&
            !event._def.extendedProps.allday && (
              <Typography
                style={{
                  color: titleStyle.color,
                  opacity: '70%',
                  fontWeight: '500',
                  fontSize: '10px',
                  lineHeight: '16px',
                  letterSpacing: '0%',
                  verticalAlign: 'middle'
                }}
              >
                {startTime} {!showCompact && endTime && ` - ${endTime}`}
              </Typography>
            )
          }
        />
        {isMoreThan60 &&
          !showCompact &&
          !isMonthView &&
          !event._def.extendedProps.allday && (
            <CardContent
              sx={{
                p: 0,
                '& .MuiCardContent-content': {
                  overflow: 'hidden'
                }
              }}
            >
              {event._def.extendedProps.location && (
                <Typography
                  style={{
                    marginRight: 2,
                    fontWeight: '500',
                    fontStyle: 'Medium',
                    fontSize: '10px',
                    lineHeight: '16px',
                    letterSpacing: '0%',
                    verticalAlign: 'middle',
                    color: titleStyle.color,
                    textOverflow: 'ellipsis',
                    overflow: 'hidden',
                    whiteSpace: 'nowrap'
                  }}
                >
                  {event._def.extendedProps.location}
                </Typography>
              )}
              <Box sx={{ display: 'flex', alignItems: 'flex-start' }}>
                {displayDescription && (
                  <Typography
                    sx={{
                      fontWeight: 500,
                      fontSize: '10px',
                      lineHeight: '16px',
                      letterSpacing: '0%',
                      opacity: 0.8,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      display: '-webkit-box',
                      WebkitBoxOrient: 'vertical',
                      whiteSpace: 'nowrap',
                      flex: 1,
                      maxWidth: '100%'
                    }}
                    style={{ color: titleStyle.color }}
                  >
                    {displayDescription}
                  </Typography>
                )}
              </Box>
            </CardContent>
          )}
        {(isMoreThan60 || eventLength === 60) &&
          !isMonthView &&
          !event._def.extendedProps.allday &&
          event._def.extendedProps.organizer &&
          !showCompact &&
          window.displayOrgAvatar && (
            <Avatar
              color={OrganizerAvatar.color}
              size="xs"
              sx={{
                bottom: 0,
                right: 0,
                margin: '8px',
                position: 'absolute',
                border: '2px solid white'
              }}
            >
              {OrganizerAvatar.children}
            </Avatar>
          )}
      </Card>
    )

    return (
      <EventHoverPreview
        anchorRef={cardRef}
        disabled={arg.isDragging || arg.isResizing || arg.isMirror}
        title={event.title}
        time={
          previewEndLabel
            ? `${previewStartLabel} – ${previewEndLabel}`
            : previewStartLabel
        }
        calendarName={calendarLabel(calendar, user?.openpaasId, t)}
        calendarColor={effectiveColor.light}
        location={showDetails ? (props.location as string) : undefined}
        description={showDetails ? displayDescription : undefined}
      >
        {chip}
      </EventHoverPreview>
    )
  } catch (e) {
    return (
      <ErrorEventChip event={event} errorHandler={errorHandler} error={e} />
    )
  }
}
