import { computeEventRecipients } from '@common/features/MailComposer/eventRecipients'
import { userAttendee } from '@common/features/User/models/attendee'
import { userOrganiser } from '@common/features/User/userDataTypes'

const attendee = (
  cal_address: string,
  cutype: 'INDIVIDUAL' | 'RESOURCE' = 'INDIVIDUAL'
): userAttendee => new userAttendee({ cal_address, cutype })

describe('computeEventRecipients', () => {
  it('writes to the organizer and every attendee but the user', () => {
    expect(
      computeEventRecipients(
        {
          organizer: new userOrganiser({ cal_address: 'boss@example.com' }),
          attendee: [
            attendee('me@example.com'),
            attendee('alice@example.com'),
            attendee('bob@example.com')
          ]
        },
        'me@example.com'
      )
    ).toEqual(['boss@example.com', 'alice@example.com', 'bob@example.com'])
  })

  it('names each participant once, the user in no case and no room', () => {
    expect(
      computeEventRecipients(
        {
          organizer: new userOrganiser({ cal_address: 'Alice@Example.com' }),
          attendee: [
            attendee('alice@example.com'),
            attendee('mailto:ME@example.com'),
            attendee('room@example.com', 'RESOURCE'),
            attendee('mailto:bob@example.com')
          ]
        },
        'me@example.com'
      )
    ).toEqual(['Alice@Example.com', 'bob@example.com'])
  })

  it('leaves the user alone when they organize an event for themselves', () => {
    expect(
      computeEventRecipients(
        {
          organizer: new userOrganiser({ cal_address: 'me@example.com' }),
          attendee: []
        },
        'me@example.com'
      )
    ).toEqual([])
  })

  it('keeps an address that cannot be decoded', () => {
    expect(
      computeEventRecipients(
        {
          organizer: new userOrganiser({ cal_address: 'me@example.com' }),
          attendee: [attendee('50%off@example.com')]
        },
        'me@example.com'
      )
    ).toEqual(['50%off@example.com'])
  })

  it('knows the user in a percent-encoded address', () => {
    expect(
      computeEventRecipients(
        {
          organizer: new userOrganiser({
            cal_address: 'alice%2Bops@example.com'
          }),
          attendee: [attendee('bob@example.com')]
        },
        'alice+ops@example.com'
      )
    ).toEqual(['bob@example.com'])
  })
})
