import type { JSX } from 'react'
import { useAppSelector } from '@common/app/hooks'
import { useAttendeesFreeBusy } from '@common/components/Attendees/useFreeBusy'
import { renderAttendeeBadge } from '@common/components/Event/utils/eventUtils'
import { useScreenSizeDetection } from '@common/useScreenSizeDetection'
import { extractEventBaseUuid } from '@common/utils/extractEventBaseUuid'
import {
  AvatarGroup,
  Box,
  Button,
  Typography,
  useTheme
} from '@linagora/twake-mui'
import PeopleAltOutlinedIcon from '@mui/icons-material/PeopleAltOutlined'
import { useState } from 'react'
import { useI18n } from 'twake-i18n'
import { makeAttendeePreview } from '.'
import { userAttendee } from '@common/features/User/models/attendee'
import { getTeamOrganizer } from './teamOrganizer'

interface EventPreviewAttendeesProps {
  attendees: userAttendee[]
  organizer: userAttendee | undefined
  organizerSentBy?: string
  organizerSentByExternal?: boolean
  allAttendees: userAttendee[]
  start?: string
  end?: string
  timezone?: string
  eventUid?: string | null
  isTeamCalendar?: boolean
  teamName?: string
}

const ATTENDEE_DISPLAY_LIMIT = 3
// The attendee list comes from the organizer: bound the free/busy lookups it
// triggers from the browser of each recipient
const FREE_BUSY_ATTENDEE_LIMIT = 50

export function EventPreviewAttendees({
  attendees,
  organizer,
  organizerSentBy,
  organizerSentByExternal,
  allAttendees,
  start,
  end,
  timezone,
  eventUid,
  isTeamCalendar,
  teamName
}: EventPreviewAttendeesProps): JSX.Element {
  const { t } = useI18n()
  const theme = useTheme()
  const { isTooSmall: isMobile } = useScreenSizeDetection()
  const infoIconColor = theme.vars.palette.text.primary
  const infoIconSx = { minWidth: '25px', marginRight: 2, color: infoIconColor }
  // Icon takes 25px width + 16px (mr: 2) = 41px, use negative margin to align avatars
  const mobileAvatarOffset = '-42px'
  const userEmail = useAppSelector(state => state.user.userData.email)
  const [showAllAttendees, setShowAllAttendees] = useState(false)

  const attendeePreview = makeAttendeePreview(allAttendees, t)

  const toFreeBusyAttendee = (
    a: userAttendee
  ): { email: string; userId: null } => ({
    email: a.cal_address,
    userId: null
  })

  const freeBusyAttendees = allAttendees
    .filter(
      attendee =>
        attendee.partstat !== 'ACCEPTED' && attendee.partstat !== 'DECLINED'
    )
    .slice(0, FREE_BUSY_ATTENDEE_LIMIT)
  // a result kept for an attendee pushed out of the limit is not shown
  const freeBusyEmails = new Set(freeBusyAttendees.map(a => a.cal_address))

  const freeBusyMap = useAttendeesFreeBusy({
    existingAttendees: freeBusyAttendees.map(toFreeBusyAttendee),
    newAttendees: [],
    start: start ?? '',
    end: end ?? '',
    timezone: timezone ?? 'UTC',
    eventUid: extractEventBaseUuid(eventUid ?? ''),
    enabled: !!(start && end && showAllAttendees)
  })

  const busyCaption = (a: userAttendee): string | undefined =>
    freeBusyEmails.has(a.cal_address) && freeBusyMap[a.cal_address] === 'busy'
      ? a.cal_address === userEmail
        ? t('event.freeBusy.busyCalOwner')
        : t('event.freeBusy.busy')
      : undefined

  const {
    isTeamOverride,
    displayOrganizer,
    isOriginalOrganizer,
    organizerCaption
  } = getTeamOrganizer({ teamName, organizer, t })

  return (
    <>
      <Box className="u-flex u-flex-items-start">
        <Box sx={{ ...infoIconSx, mt: 1 }}>
          <PeopleAltOutlinedIcon />
        </Box>
        <Box
          className="u-flex"
          sx={{
            marginBottom: 1,
            flexDirection: isMobile ? 'column' : 'row',
            gap: isMobile ? 2 : undefined
          }}
        >
          <Box
            className="u-flex u-flex-items-center u-flex-justify-between"
            sx={{
              marginRight: 2
            }}
          >
            <Box>
              <Typography>
                {t('eventPreview.guests', {
                  smart_count: allAttendees.length
                })}
              </Typography>
              <Typography sx={{ fontSize: '13px', color: 'text.secondary' }}>
                {attendeePreview}
              </Typography>
            </Box>
            {isMobile && showAllAttendees && (
              <Button
                variant="text"
                size="small"
                sx={{
                  marginLeft: 2,
                  fontSize: '14px',
                  color: 'text.secondary',
                  alignSelf: 'center'
                }}
                onClick={() => setShowAllAttendees(false)}
              >
                {t('eventPreview.showLess')}
              </Button>
            )}
          </Box>

          {!showAllAttendees && (
            <Box
              className="u-flex u-flex-row u-flex-items-center"
              sx={{
                ml: isMobile ? mobileAvatarOffset : undefined
              }}
            >
              <AvatarGroup
                max={ATTENDEE_DISPLAY_LIMIT}
                sx={{
                  '& .MuiAvatar-root': {
                    '&:last-child': {
                      marginLeft: 'var(--AvatarGroup-spacing, -8px)'
                    }
                  }
                }}
              >
                {displayOrganizer &&
                  renderAttendeeBadge({
                    a: displayOrganizer,
                    key: 'org',
                    t,
                    isFull: showAllAttendees,
                    isOrganizer: isOriginalOrganizer,
                    isTeamCalendar,
                    caption: organizerCaption,
                    isTeamOverride,
                    originalOrganizer: organizer,
                    sentBy: organizerSentBy,
                    sentByExternal: organizerSentByExternal
                  })}
                {attendees.map((a, idx) =>
                  renderAttendeeBadge({
                    a,
                    key: idx.toString(),
                    t,
                    isFull: showAllAttendees
                  })
                )}
              </AvatarGroup>
              <Button
                variant="text"
                size="small"
                sx={{
                  marginLeft: 2,
                  color: 'text.secondary',
                  alignSelf: 'center'
                }}
                onClick={() => setShowAllAttendees(true)}
              >
                {t('eventPreview.showMore')}
              </Button>
            </Box>
          )}

          {!isMobile && showAllAttendees && (
            <Button
              variant="text"
              size="small"
              sx={{
                marginLeft: 2,
                color: 'text.secondary',
                alignSelf: 'center'
              }}
              onClick={() => setShowAllAttendees(false)}
            >
              {t('eventPreview.showLess')}
            </Button>
          )}
        </Box>
      </Box>

      {showAllAttendees &&
        displayOrganizer &&
        renderAttendeeBadge({
          a: displayOrganizer,
          key: 'org',
          t,
          isFull: showAllAttendees,
          isOrganizer: isOriginalOrganizer,
          isTeamCalendar,
          caption: organizerCaption,
          isTeamOverride,
          originalOrganizer: organizer,
          sentBy: organizerSentBy,
          sentByExternal: organizerSentByExternal
        })}
      {showAllAttendees &&
        attendees.map((a, idx) =>
          renderAttendeeBadge({
            a,
            key: idx.toString(),
            t,
            isFull: showAllAttendees,
            isOrganizer: false,
            caption: busyCaption(a)
          })
        )}
    </>
  )
}
