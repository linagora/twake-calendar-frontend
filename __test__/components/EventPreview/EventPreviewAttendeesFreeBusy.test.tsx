import type { MockedFunction } from 'vitest'
import { EventPreviewAttendees } from '@common/components/EventPreview/EventPreviewAttendees'
import * as FreeBusyDao from '@common/features/Events/FreeBusyDao'
import * as UserDao from '@common/features/User/UserDao'
import { userAttendee } from '@common/features/User/models/attendee'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../utils/Renderwithproviders'

vi.mock('@common/features/Events/FreeBusyDao')
vi.mock('@common/features/User/UserDao')

const mockFetchUserByEmail = UserDao.fetchUserByEmail as MockedFunction<
  typeof UserDao.fetchUserByEmail
>
const mockPOST = FreeBusyDao.fetchFreeBusyPost as MockedFunction<
  typeof FreeBusyDao.fetchFreeBusyPost
>

const PENDING_ATTENDEES = Array.from(
  { length: 120 },
  (_, i) =>
    new userAttendee({
      cal_address: `guest${i}@example.com`,
      cn: `Guest ${i}`,
      partstat: 'NEEDS-ACTION'
    })
)

function renderPreview(): void {
  renderWithProviders(
    <EventPreviewAttendees
      attendees={PENDING_ATTENDEES}
      organizer={undefined}
      allAttendees={PENDING_ATTENDEES}
      start="2026-03-14T14:00:00"
      end="2026-03-14T15:00:00"
      timezone="Europe/Paris"
      eventUid="event-uid"
    />,
    {
      user: { userData: { email: 'me@example.com' } }
    }
  )
}

describe('EventPreviewAttendees free/busy lookups', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockFetchUserByEmail.mockImplementation(email =>
      Promise.resolve([{ _id: `id-${email}` }])
    )
    mockPOST.mockResolvedValue({ start: '', end: '', users: [] })
  })

  it('resolves a bounded number of pending attendees, once per preview', async () => {
    renderPreview()
    expect(mockFetchUserByEmail).not.toHaveBeenCalled()

    fireEvent.click(screen.getByText('eventPreview.showMore'))
    await waitFor(() => expect(mockPOST).toHaveBeenCalledTimes(1))
    expect(mockFetchUserByEmail).toHaveBeenCalledTimes(50)
    expect(mockPOST.mock.calls[0][0].userIds).toHaveLength(50)

    fireEvent.click(screen.getByText('eventPreview.showLess'))
    fireEvent.click(screen.getByText('eventPreview.showMore'))
    await waitFor(() => expect(mockPOST).toHaveBeenCalledTimes(2))
    expect(mockFetchUserByEmail).toHaveBeenCalledTimes(50)
  })
})
