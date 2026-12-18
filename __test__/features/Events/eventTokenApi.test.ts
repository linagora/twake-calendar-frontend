import {
  buildSharedEventUrl,
  getOrCreateEventAddAttendeeToken,
  parseEventResourcePath
} from '@common/features/Events/eventTokenApi'
import { api } from '@common/utils/apiUtils'

vi.mock('@common/utils/apiUtils', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn()
  }
}))

describe('eventTokenApi', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('parseEventResourcePath', () => {
    it('parses standard and leading-slash-less event URLs', () => {
      expect(
        parseEventResourcePath('/calendars/home1/cal1/ev%201.ics')
      ).toEqual({
        calendarHomeId: 'home1',
        calendarId: 'cal1',
        eventId: 'ev%201'
      })
      expect(parseEventResourcePath('calendars/home1/cal1/ev1.ics')).toEqual({
        calendarHomeId: 'home1',
        calendarId: 'cal1',
        eventId: 'ev1'
      })
    })

    it('returns null for invalid URLs', () => {
      expect(parseEventResourcePath('')).toBeNull()
      expect(parseEventResourcePath('/calendars/home1/cal1')).toBeNull()
      expect(parseEventResourcePath('/other/home1/cal1/ev1.ics')).toBeNull()
    })
  })

  describe('getOrCreateEventAddAttendeeToken', () => {
    it('reuses an existing ADD_ATTENDEE token without calling POST', async () => {
      vi.mocked(api.get).mockReturnValue({
        json: vi.fn().mockResolvedValue([
          { eventToken: 'view-1', right: 'VIEW' },
          {
            eventToken: 'expiring',
            right: 'ADD_ATTENDEE',
            expiration: '2099-01-01T00:00:00Z'
          },
          { eventToken: 'add-1', right: 'ADD_ATTENDEE' }
        ])
      } as never)

      const token = await getOrCreateEventAddAttendeeToken(
        '/calendars/home1/cal1/ev1.ics'
      )

      expect(token).toBe('add-1')
      expect(api.get).toHaveBeenCalledWith(
        'api/events/home1/cal1/ev1/eventTokens'
      )
      expect(api.post).not.toHaveBeenCalled()
    })

    it('creates an ADD_ATTENDEE token without expiration when none exists', async () => {
      vi.mocked(api.get).mockReturnValue({
        json: vi.fn().mockResolvedValue([
          { eventToken: 'view-1', right: 'VIEW' },
          {
            eventToken: 'expiring',
            right: 'ADD_ATTENDEE',
            expiration: '2099-01-01T00:00:00Z'
          }
        ])
      } as never)
      vi.mocked(api.post).mockReturnValue({
        json: vi
          .fn()
          .mockResolvedValue({ eventToken: 'add-new', right: 'ADD_ATTENDEE' })
      } as never)

      const token = await getOrCreateEventAddAttendeeToken(
        '/calendars/home1/cal1/ev1.ics'
      )

      expect(token).toBe('add-new')
      expect(api.post).toHaveBeenCalledWith(
        'api/events/home1/cal1/ev1/eventTokens',
        { json: { right: 'ADD_ATTENDEE' } }
      )
    })
  })

  describe('buildSharedEventUrl', () => {
    it('builds the /sharedEvents URL with eventToken query parameter', () => {
      expect(
        buildSharedEventUrl('https://excal.example.com/', 'tok-123').href
      ).toBe('https://excal.example.com/sharedEvents?eventToken=tok-123')
    })
  })
})
