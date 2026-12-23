import { userOrganiser } from '@common/features/User/userDataTypes'
import { userAttendee } from '@common/features/User/models/attendee'
import fr from '@common/locales/fr.json'
import { DateSelectInfo } from '@fullcalendar/react'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import {
  useMeetingSlotHarness,
  FIRST,
  LONG,
  NADIA,
  PAUL,
  SELF,
  SELF_ID,
  ctx,
  editedEvent,
  finderFreeBusy,
  lastBody,
  openFinder,
  openFinderIn,
  rangeAt,
  renderEdit,
  renderModal,
  setup,
  state,
  uidsAsked,
  usersAsked,
  type Json,
  save
} from './helpers'

vi.hoisted(() => {
  window.CALENDAR_BASE_URL = 'https://calendar.example.com'
})

vi.mock('@linagora/twake-websocket', async () => ({
  __esModule: true,
  ...(await vi.importActual('@linagora/twake-websocket')),
  assertWebSocketAlive: vi.fn()
}))

useMeetingSlotHarness()

describe('Trouver un créneau: the organizer of a team calendar (R3)', () => {
  const TEAM = 'u-team'
  const teamState = {
    ...state,
    calendars: {
      pending: false,
      list: {
        ...state.calendars.list,
        [`${TEAM}/cal`]: {
          id: `${TEAM}/cal`,
          name: 'Equipe produit',
          color: '#0a0',
          delegated: true,
          access: { write: true },
          invite: [],
          owner: {
            firstname: 'Equipe',
            lastname: 'Produit',
            emails: ['team@example.com'],
            teamCalendar: true,
            id: TEAM
          }
        }
      }
    }
  }

  const savedOrganizer = (): string => {
    const put = ctx.calls.find(
      c => c.method === 'PUT' && c.url.pathname.startsWith('/dav/calendars/')
    )
    return (put?.text.match(/"organizer".{0,120}/i) ?? [''])[0]
  }

  it('searches the organizer of a team event being edited, and saves the same one', async () => {
    const event = editedEvent({
      uid: 'evt-team',
      calId: `${TEAM}/cal`,
      organizer: new userOrganiser({
        cn: 'Nadia Ferrand',
        cal_address: 'nadia@example.com'
      }),
      attendee: [
        new userAttendee({
          cn: 'Nadia Ferrand',
          cal_address: 'nadia@example.com'
        }),
        new userAttendee({
          cn: 'Paul Lemaire',
          cal_address: 'paul@example.com'
        })
      ],
      URL: `/calendars/${TEAM}/cal/evt-team.ics`
    })
    const user = renderEdit(
      event,
      undefined,
      teamState.calendars.list[`${TEAM}/cal`]
    )
    await openFinderIn(user)
    const self = lastBody().people.find((p: Json) => p.self)

    expect(self.name).toBe('Nadia Ferrand')
    expect(usersAsked()).toContain('u-nadia')
    expect(usersAsked()).not.toContain(SELF_ID)
    expect(lastBody().people).toHaveLength(2)

    await user.click(
      screen.getByRole('button', { name: 'Revenir au formulaire' })
    )
    await user.click(screen.getByRole('button', { name: fr.actions.save }))
    await waitFor(() => expect(savedOrganizer()).not.toBe(''), LONG)
    expect(savedOrganizer()).toContain('nadia@example.com')
    expect(savedOrganizer()).not.toContain('test@test.com')
  })

  it('searches the member picked in the menu of organizers, and saves the same one', async () => {
    const nadiaCalendar = {
      ...teamState.calendars.list[`${TEAM}/cal`],
      invite: [{ principal: 'principals/users/u-nadia', access: 5 }]
    }
    ctx.stateOver = {
      ...teamState,
      calendars: {
        ...teamState.calendars,
        list: { ...teamState.calendars.list, [`${TEAM}/cal`]: nadiaCalendar }
      }
    }
    const user = await setup([PAUL])
    await user.click(
      screen.getByRole('button', { name: fr.common.moreOptions })
    )
    fireEvent.mouseDown(screen.getByLabelText(fr.event.form.calendar))
    await user.click(await screen.findByText('Equipe produit', {}, LONG))
    fireEvent.mouseDown(
      await screen.findByRole('combobox', { name: fr.event.organizer }, LONG)
    )
    await user.click(
      await screen.findByRole('option', { name: /Nadia Ferrand/ }, LONG)
    )
    await openFinderIn(user)

    const self = lastBody().people.find((p: Json) => p.self)
    expect(self.name).toBe('Nadia Ferrand')
    expect(usersAsked()).toContain('u-nadia')

    await user.click(
      screen.getByRole('button', { name: 'Revenir au formulaire' })
    )
    const saved = await save()
    expect(saved.organizer.cal_address).toContain('nadia@example.com')
  })

  it('searches the default organizer when nobody was chosen', async () => {
    ctx.stateOver = teamState
    ctx.directory = [PAUL]
    const user = await setup([PAUL])
    await user.click(
      screen.getByRole('button', { name: fr.common.moreOptions })
    )
    fireEvent.mouseDown(screen.getByLabelText(fr.event.form.calendar))
    await user.click(await screen.findByText('Equipe produit', {}, LONG))
    await openFinderIn(user)
    const self = lastBody().people.find((p: Json) => p.self)

    expect(self.name).toBe('test')
    expect(usersAsked()).toContain(SELF_ID)
  })
})

describe('Trouver un créneau: the uid of the event in the free/busy request (C3)', () => {
  it('sends no uid when creating', async () => {
    await openFinder([PAUL])

    expect(finderFreeBusy().length).toBeGreaterThan(0)
    expect(uidsAsked()).toEqual([])
  })

  it('sends no uid when duplicating an event', async () => {
    ctx.extra = { event: editedEvent() }
    const user = renderModal(null as any)
    ctx.directory = [NADIA, PAUL]
    await openFinderIn(user)

    expect(uidsAsked()).toEqual([])
  })

  it('excludes the event itself when a simple event is edited', async () => {
    const user = renderEdit(editedEvent())
    await openFinderIn(user)

    expect(uidsAsked()).toEqual(['evt-1'])
  })

  it('excludes the master event when the whole series is edited', async () => {
    const user = renderEdit(editedEvent({ uid: 'series-1' }), 'all')
    await openFinderIn(user)

    expect(uidsAsked()).toEqual(['series-1'])
  })

  it('sends no uid when a single occurrence is edited', async () => {
    const user = renderEdit(
      editedEvent({
        uid: 'series-1/20270106T090000Z',
        recurrenceId: '2027-01-06T09:00:00Z'
      }),
      'solo'
    )
    await openFinderIn(user)

    expect(uidsAsked()).toEqual([])
  })
})

describe('Trouver un créneau: the first week searched (C7)', () => {
  const week = async (now: string, range: DateSelectInfo): Promise<void> => {
    vi.setSystemTime(new Date(now))
    await openFinder([NADIA], range)
  }

  it('is the week of the start when it is in the future', async () => {
    await week(
      '2026-12-21T09:00:00Z',
      rangeAt('2027-01-06T10:00', '2027-01-06T11:00')
    )

    expect(lastBody().horizon).toEqual({
      start: '2027-01-04',
      end: '2027-01-17'
    })
    expect(lastBody().period).toEqual({
      start: '2027-01-04',
      end: '2027-01-10'
    })
  })

  it('is the week of today when the event started long ago', async () => {
    await week(
      '2026-12-23T09:00:00Z',
      rangeAt('2026-03-04T10:00', '2026-03-04T11:00')
    )

    expect(lastBody().horizon).toEqual({
      start: '2026-12-21',
      end: '2027-01-03'
    })
    expect(lastBody().period).toEqual({
      start: '2026-12-21',
      end: '2026-12-27'
    })
  })

  it('is the week of today when a series edited began long ago', async () => {
    vi.setSystemTime(new Date('2026-12-23T09:00:00Z'))
    const user = renderEdit(
      editedEvent({
        uid: 'series-1',
        start: '2024-03-06T09:00:00Z',
        end: '2024-03-06T10:00:00Z'
      }),
      'all'
    )
    await openFinderIn(user)

    expect(lastBody().period).toEqual({
      start: '2026-12-21',
      end: '2026-12-27'
    })
  })

  it.each([
    ['a Saturday', '2027-01-09T10:00', '2027-01-09T11:00'],
    ['a Sunday', '2027-01-10T10:00', '2027-01-10T11:00']
  ])('is the next Monday when the start is %s', async (_day, start, end) => {
    await week('2026-12-21T09:00:00Z', rangeAt(start, end))

    expect(lastBody().horizon).toEqual({
      start: '2027-01-11',
      end: '2027-01-24'
    })
    expect(lastBody().period).toEqual({
      start: '2027-01-11',
      end: '2027-01-17'
    })
  })

  it.each([
    ['a Saturday', '2026-12-26T09:00:00Z'],
    ['a Sunday', '2026-12-27T09:00:00Z']
  ])(
    'is the next Monday when today is %s and the start is past',
    async (_d, now) => {
      await week(now, rangeAt('2026-11-02T10:00', '2026-11-02T11:00'))

      expect(lastBody().period).toEqual({
        start: '2026-12-28',
        end: '2027-01-03'
      })
      expect(lastBody().horizon).toEqual({
        start: '2026-12-28',
        end: '2027-01-10'
      })
    }
  )

  it('shows that week in the selector', async () => {
    await week(
      '2026-12-21T09:00:00Z',
      rangeAt('2027-01-09T10:00', '2027-01-09T11:00')
    )

    await screen.findByRole('button', { name: FIRST }, LONG)
    expect(screen.getByRole('combobox', { name: 'Semaine' })).toHaveValue('0')
    expect(
      within(screen.getByRole('combobox', { name: 'Semaine' })).getAllByRole(
        'option'
      )[0]
    ).toHaveTextContent(/11/)
  })
})

describe('Trouver un créneau: the addresses of the organizer (C8)', () => {
  it('does not count the organizer, stored with mailto:, as a participant', async () => {
    ctx.stateOver = {
      ...state,
      user: {
        ...state.user,
        organiserData: { cn: 'test', cal_address: 'mailto:Test@Test.com' }
      }
    }
    const user = await setup([SELF])
    await screen.findAllByText('test', {}, LONG)

    expect(
      screen.queryByRole('button', { name: 'Trouver un créneau' })
    ).toBeNull()
    expect(user).toBeDefined()
  })

  it('lists the organizer once when the event also names them with mailto: and capitals', async () => {
    const user = renderEdit(editedEvent())
    await openFinderIn(user)
    const { people } = lastBody()

    expect(people).toHaveLength(2)
    expect(people.filter((p: Json) => p.self)).toHaveLength(1)
    expect(people.find((p: Json) => !p.self).name).toBe('Paul Lemaire')
  })

  it('recognises the organizer stored with mailto: in the free/busy users too', async () => {
    ctx.stateOver = {
      ...state,
      user: {
        ...state.user,
        organiserData: { cn: 'test', cal_address: 'mailto:test@test.com' }
      }
    }
    await openFinder([PAUL])

    expect(lastBody().people).toHaveLength(2)
  })
})

describe('Trouver un créneau: how many people can be searched', () => {
  const guests = (n: number): userAttendee[] =>
    Array.from(
      { length: n },
      (_, i) =>
        new userAttendee({
          cn: `Guest ${i}`,
          cal_address: `guest${i}@example.org`
        })
    )
  const edited = (others: number): Json =>
    editedEvent({
      attendee: [
        new userAttendee({ cn: 'test', cal_address: 'test@test.com' }),
        ...guests(others)
      ]
    })

  it('offers no button with 20 other people, 21 with the organizer', async () => {
    renderEdit(edited(20))
    await screen.findByLabelText(fr.event.form.title, {}, LONG)
    await new Promise(r => setTimeout(r, 500))

    expect(
      screen.queryByRole('button', { name: 'Trouver un créneau' })
    ).toBeNull()
  })

  it('still offers it with 19 other people, 20 with the organizer', async () => {
    const user = renderEdit(edited(19))
    await openFinderIn(user)

    expect(lastBody().people).toHaveLength(20)
  })
})
