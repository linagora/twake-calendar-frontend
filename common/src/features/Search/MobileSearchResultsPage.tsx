import SearchResultsHeading from './SearchResultsHeading'
import { useAppSelector } from '@common/app/hooks'
import EventPreviewModal from '@common/components/EventPreview'
import { Box, Typography } from '@linagora/twake-mui'
import { visuallyHidden } from '@common/utils/visuallyHidden'
import { useI18n } from 'twake-i18n'
import { AttendeesFilter } from './AttendeesFilter'
import { normalizeCalendars } from './calendarColorUtils'
import { OrganizersFilter } from './OrganizersFilter'
import { ResultsList } from './ResultsList'
import { SearchInFilter } from './SearchInFilter'
import './searchResult.styl'
import {
  RenderMobileDate,
  RenderMobileEventCard
} from './mobileSearchResultsComponents'
import { dayZoneOf, ownerPartstatOf } from './searchResultsComponents'
import { SearchEventResult } from './types/SearchEventResult'
import { useEventPreview } from './useEventPreview'
import { CALENDAR_VIEWS } from '@common/components/Calendar/utils/constants'
import {
  calendarLabel,
  eventAccessibleLabel,
  ownAnswer
} from '@common/components/Event/utils/eventAccessibleLabel'

const MobileSearchResultsPage: React.FC = () => {
  const searchResults = useAppSelector(state => state.searchResult)
  const hasSearchParams =
    searchResults.searchParams.search !== '' ||
    searchResults.searchParams.filters.keywords !== '' ||
    searchResults.searchParams.filters.organizers.length > 0 ||
    searchResults.searchParams.filters.attendees.length > 0

  const displaySearch =
    !!searchResults.hits ||
    !!searchResults.error ||
    searchResults.loading ||
    hasSearchParams

  return (
    <Box className="u-flex u-flex-column u-h-100 u-ov-hidden">
      <Typography component="h1" sx={visuallyHidden}>
        <SearchResultsHeading />
      </Typography>
      <FiltersButtons />
      {displaySearch && (
        <Box className="u-m-1 u-ov-auto" sx={{ flex: 1, minHeight: 0 }}>
          <ResultsList
            loading={searchResults.loading}
            error={searchResults.error}
            hits={searchResults.hits}
            results={searchResults.results}
            renderItem={(result, idx) => (
              <MobileResultItem
                key={`row-${idx}-event-${result.data.uid}`}
                eventData={result}
              />
            )}
            noResultsTitleSx={{ variant: 'h5' }}
            noResultsSubtitleSx={{ variant: 'subtitle1' }}
          />
        </Box>
      )}
    </Box>
  )
}

export default MobileSearchResultsPage

const FiltersButtons: React.FC = () => (
  <Box
    className="u-ph-1 u-pv-half"
    sx={{
      display: 'flex',
      overflowX: 'auto',
      gap: 2,
      scrollbarWidth: 'none',
      '&::-webkit-scrollbar': { display: 'none' },
      backgroundColor: 'background.paper',
      minHeight: '48px'
    }}
  >
    <SearchInFilter mode="mobile" />
    <OrganizersFilter mode="mobile" />
    <AttendeesFilter mode="mobile" />
  </Box>
)

const MobileResultItem: React.FC<{ eventData: SearchEventResult }> = ({
  eventData
}) => {
  const { t } = useI18n()

  const rawCalendars = useAppSelector(state => state.calendars.list)
  const calendars = normalizeCalendars(rawCalendars)

  const calId = `${eventData.data.userId}/${eventData.data.calendarId}`
  const calendar = calendars[calId]
  const userId = useAppSelector(state => state.user.userData?.openpaasId)

  const { openPreview, setOpenPreview, handleOpen, timeZone, previewEventId } =
    useEventPreview(eventData, calendar)

  const startDate = new Date(eventData.data.start)
  const endDate = eventData.data.end ? new Date(eventData.data.end) : startDate

  return (
    <>
      <Box
        className="u-pt-half u-c-pointer u-flex-items-center u-ta-left"
        sx={{
          display: 'grid',
          gridTemplateColumns: '10%',
          gridAutoFlow: 'column',
          gap: 2
        }}
        role="button"
        tabIndex={0}
        aria-label={eventAccessibleLabel({
          title: eventData.data.summary,
          start: startDate,
          end: endDate,
          allDay: !!eventData.data.allDay,
          calendarName: calendarLabel(calendar, userId, t),
          partstat: ownAnswer(
            calendar,
            userId,
            ownerPartstatOf(calendar, eventData.data)
          ),
          timeZone,
          t
        })}
        onClick={() => void handleOpen()}
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            void handleOpen()
          }
        }}
      >
        <RenderMobileDate
          startDate={startDate}
          t={t}
          timeZone={dayZoneOf(!!eventData.data.allDay, timeZone)}
        />
        <RenderMobileEventCard
          eventData={eventData}
          calendar={calendar}
          timeZone={timeZone}
        />
      </Box>

      {calendar && previewEventId && (
        <EventPreviewModal
          eventId={previewEventId}
          calId={calendar.id}
          open={openPreview}
          onClose={() => setOpenPreview(false)}
          currentView={CALENDAR_VIEWS.listWeek}
        />
      )}
    </>
  )
}
