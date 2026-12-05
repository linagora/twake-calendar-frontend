import EventPreviewModal from '@common/components/EventPreview'
import DesktopResultItem from '@common/features/Search/DesktopResultItem'
import SearchResultsPage from '@common/features/Search/SearchResultsPage'
import { defaultSearchParams } from '@common/features/Search/SearchSlice'
import { SearchEventResult } from '@common/features/Search/types/SearchEventResult'
import { screen } from '@testing-library/react'
import { renderWithProviders } from '../../utils/Renderwithproviders'

const screenSize = vi.hoisted(() => ({ isTooSmall: false }))
vi.mock('@common/useScreenSizeDetection', () => ({
  useScreenSizeDetection: (): { isTooSmall: boolean; isTablet: boolean } => ({
    isTooSmall: screenSize.isTooSmall,
    isTablet: false
  })
}))

const preloadedState = {
  user: {
    userData: {
      sub: 'test',
      email: 'test@test.com',
      sid: 'mockSid',
      openpaasId: 'user1'
    },
    tokens: { accessToken: 'token' }
  },
  calendars: {
    list: {
      'user1/cal1': {
        name: 'Calendar personal',
        id: 'user1/cal1',
        color: { light: '#FF0000', dark: '#000' },
        owner: { emails: ['test@test.com'] },
        events: {}
      }
    },
    pending: false
  }
}

const resultWithUid = (uid: string): SearchEventResult =>
  ({
    data: {
      uid,
      userId: 'user1',
      calendarId: 'cal1',
      summary: 'Team sync',
      start: '2026-11-24T10:00:00Z',
      end: '2026-11-24T11:00:00Z',
      allDay: false
    },
    _links: { self: { href: `/calendars/user1/cal1/${uid}.ics` } }
  }) as unknown as SearchEventResult

const inheritedNames = ['__proto__', 'constructor', 'toString']

describe('a search result whose uid is an inherited name (#2276)', () => {
  it.each(inheritedNames)('renders the desktop row of uid %s', uid => {
    screenSize.isTooSmall = false
    renderWithProviders(
      <DesktopResultItem
        eventData={resultWithUid(uid)}
        hasDetails={false}
        hasVideo={false}
      />,
      preloadedState
    )

    expect(screen.getByText('Team sync')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it.each(inheritedNames)('renders the mobile row of uid %s', uid => {
    screenSize.isTooSmall = true
    renderWithProviders(<SearchResultsPage />, {
      ...preloadedState,
      searchResult: {
        searchParams: defaultSearchParams,
        error: null,
        loading: false,
        results: [resultWithUid(uid)],
        hits: 1
      }
    })

    expect(screen.getByText('Team sync')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it.each(inheritedNames)('renders no preview for the store key %s', uid => {
    renderWithProviders(
      <EventPreviewModal
        eventId={uid}
        calId="user1/cal1"
        open={false}
        onClose={vi.fn()}
      />,
      preloadedState
    )

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
