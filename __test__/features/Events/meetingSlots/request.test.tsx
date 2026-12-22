import fr from '@common/locales/fr.json'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  useMeetingSlotHarness,
  BOSS,
  CALENDAR,
  CLAIRE,
  HARNESS,
  KARIM,
  LONG,
  NADIA,
  OWN_DESCRIPTION,
  OWN_TITLE,
  PAUL,
  SECRET_TITLE,
  SECRET_UID,
  SELF,
  SELF_ID,
  answer,
  asInstants,
  ctx,
  finderButton,
  harnessCalls,
  instants,
  jsonResponse,
  lastBody,
  openFinder,
  openFinderIn,
  setup,
  slot,
  usersAsked,
  type Json,
  type Person,
  state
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

describe('Trouver un créneau: the request to the harness', () => {
  it('sends one POST to HARNESS_BASE_URL/v1/meeting-slots with the user bearer token', async () => {
    await openFinder([NADIA])
    await screen.findAllByRole('button', { name: /14:00 à 15:00/ }, LONG)

    expect(harnessCalls()).toHaveLength(1)
    const call = harnessCalls()[0]
    expect(call.url.href).toBe(`${HARNESS}/v1/meeting-slots`)
    expect(call.method).toBe('POST')
    expect(call.headers.get('Authorization')).toBe('Bearer user-token')
  })

  it('sends the body of the contract for the form of the dialog', async () => {
    await openFinder([NADIA])
    const body = lastBody()

    expect(body.message).toBeNull()
    expect(body.timeZone).toBe('Europe/Paris')
    expect(body.horizon).toEqual({ start: '2027-01-04', end: '2027-01-17' })
    expect(body.period.start).toBe('2027-01-04')
    expect(body.period.end).toBe('2027-01-10')
    expect(body.rules).toEqual({
      durationMinutes: 60,
      dayPart: null,
      excludedDays: [],
      optional: []
    })
    expect(Object.keys(body).sort()).toEqual(
      ['horizon', 'message', 'people', 'period', 'rules', 'timeZone'].sort()
    )
  })

  it('lists the organizer once as self and each participant by display name', async () => {
    await openFinder([NADIA])
    const { people } = lastBody()

    expect(people).toHaveLength(2)
    expect(people.filter((p: Json) => p.self)).toHaveLength(1)
    expect(new Set(people.map((p: Json) => p.id)).size).toBe(2)
    expect(people.find((p: Json) => !p.self).name).toBe('Nadia Ferrand')
    for (const p of people) {
      expect(p.id.length).toBeGreaterThanOrEqual(1)
      expect(p.id.length).toBeLessThanOrEqual(64)
      expect(Object.keys(p).sort()).toEqual(['busy', 'id', 'name', 'self'])
    }
  })

  it('sends the busy ranges of each person over the 14 days, as instants with an offset', async () => {
    await openFinder([NADIA])
    const { people } = lastBody()
    const self = people.find((p: Json) => p.self)
    const nadia = people.find((p: Json) => !p.self)

    expect(instants(nadia.busy)).toEqual(asInstants(NADIA.busy!))
    expect(instants(self.busy)).toEqual(asInstants(SELF.busy!))
    for (const b of [...nadia.busy, ...self.busy]) {
      expect(Object.keys(b).sort()).toEqual(['end', 'start'])
      expect(b.start).toMatch(/(Z|[+-]\d{2}:\d{2})$/)
      expect(b.end).toMatch(/(Z|[+-]\d{2}:\d{2})$/)
    }
  })

  it('asks the calendar for the whole window of 14 days from the Monday', async () => {
    await openFinder([NADIA])
    const freebusy = ctx.calls.filter(
      c => c.method === 'POST' && c.url.pathname === '/dav/calendars/freebusy'
    )

    expect(freebusy.length).toBeGreaterThan(0)
    const starts = freebusy.map(c => Date.parse(c.json?.start))
    const ends = freebusy.map(c => Date.parse(c.json?.end))
    expect(Math.min(...starts)).toBeLessThanOrEqual(
      Date.parse('2027-01-03T23:00:00Z')
    )
    expect(Math.max(...ends)).toBeGreaterThanOrEqual(
      Date.parse('2027-01-17T23:00:00Z')
    )
  })

  it('sends null for a person whose calendar cannot be read', async () => {
    await openFinder([NADIA, KARIM])
    const karim = lastBody().people.find((p: Json) => /Karim/.test(p.name))

    expect(karim.busy).toBeNull()
  })

  it('sends null for a contact with no calendar, and never counts them free', async () => {
    await openFinder([NADIA, CLAIRE])
    const { people } = lastBody()
    const claire = people.find((p: Json) => /Claire/.test(p.name))

    expect(claire.busy).toBeNull()
    expect(people.find((p: Json) => p.self).busy).not.toBeNull()
  })

  it('never sends an event title, a uid, the title or the description of the form', async () => {
    const user = await setup([NADIA])
    await user.type(screen.getByLabelText(fr.event.form.title), OWN_TITLE)
    await user.click(
      screen.getByRole('button', { name: fr.event.form.addDescription })
    )
    await user.type(
      screen.getByLabelText(fr.event.form.description),
      OWN_DESCRIPTION
    )
    await user.click(finderButton())
    await waitFor(() => expect(harnessCalls()).toHaveLength(1), LONG)

    const text = harnessCalls()[0].text
    for (const secret of [
      SECRET_TITLE,
      SECRET_UID,
      OWN_TITLE,
      OWN_DESCRIPTION
    ]) {
      expect(text).not.toContain(secret)
    }
  })
})

describe('Trouver un créneau: the token', () => {
  it('goes to HARNESS_BASE_URL and to no other origin because of this feature', async () => {
    ctx.otherOrigin = () => jsonResponse({})
    const user = await openFinder([NADIA, CLAIRE])
    await user.click(screen.getByRole('button', { name: '1 h 30' }))
    await waitFor(() => expect(harnessCalls()).toHaveLength(2), LONG)

    for (const c of harnessCalls()) {
      expect(c.headers.get('Authorization')).toBe('Bearer user-token')
    }
    const foreign = ctx.calls.filter(
      c => c.url.origin !== HARNESS && c.url.origin !== CALENDAR
    )
    for (const c of foreign) {
      expect(c.headers.get('Authorization')).toBeNull()
    }
    expect(JSON.stringify(ctx.calls.map(c => c.text))).not.toContain(
      'user-token'
    )
  })

  it('does not send the token to the harness while the setting is absent', async () => {
    delete (window as any).HARNESS_BASE_URL
    await setup([NADIA])
    await screen.findByRole('img', { name: fr.event.freeBusy.busy }, LONG)

    expect(ctx.calls.filter(c => c.url.origin === HARNESS)).toHaveLength(0)
  })
})

describe('Trouver un créneau: the free/busy request of the calendar', () => {
  it('carries the timezone of the event, so all-day events are read there', async () => {
    await openFinder([NADIA])
    const freebusy = ctx.calls.filter(
      c => c.method === 'POST' && c.url.pathname === '/dav/calendars/freebusy'
    )

    expect(freebusy.length).toBeGreaterThan(0)
    for (const c of freebusy) {
      expect(c.json?.timezone).toBe('Europe/Paris')
    }
  })
})

describe('Trouver un créneau: the organizer of the search (C2)', () => {
  const delegated = {
    id: 'u-boss/cal',
    name: 'Agenda du patron',
    color: '#00f',
    delegated: true,
    access: { write: true },
    link: 'https://example.com/boss.json',
    owner: {
      emails: ['boss@example.com'],
      firstname: 'Big',
      lastname: 'Boss'
    }
  }
  const team = {
    id: 'team-1/cal',
    name: 'Equipe produit',
    color: '#0a0',
    delegated: true,
    access: { write: true },
    link: 'https://example.com/team.json',
    owner: {
      emails: ['team@example.com'],
      firstname: 'Equipe',
      lastname: 'Produit',
      teamCalendar: true
    }
  }

  beforeEach(() => {
    ctx.extraPeople = [BOSS]
  })

  async function createIn(
    calendar: Json,
    people: Person[],
    open = true
  ): Promise<ReturnType<typeof userEvent.setup>> {
    ctx.stateOver = {
      ...state,
      calendars: {
        ...state.calendars,
        list: { ...state.calendars.list, [calendar.id]: calendar }
      }
    }
    const user = await setup(people)
    await user.click(
      screen.getByRole('button', { name: fr.common.moreOptions })
    )
    fireEvent.mouseDown(screen.getByLabelText(fr.event.form.calendar))
    await user.click(await screen.findByText(calendar.name, {}, LONG))
    expect(
      screen.getByRole('combobox', { name: /Calendrier/i })
    ).toHaveTextContent(calendar.name)
    if (open) await openFinderIn(user)
    return user
  }

  it('searches the owner of a delegated calendar, with their busy ranges', async () => {
    ctx.extraPeople = [BOSS]
    await createIn(delegated, [PAUL])
    const self = lastBody().people.find((p: Json) => p.self)

    expect(self.name).toBe('Big Boss')
    expect(instants(self.busy)).toEqual(asInstants(BOSS.busy!))
    expect(usersAsked()).toContain('u-boss')
  })

  it('does not search the signed-in user unless they are a participant', async () => {
    await createIn(delegated, [PAUL])

    expect(usersAsked()).not.toContain(SELF_ID)
    expect(lastBody().people).toHaveLength(2)
  })

  it('searches the signed-in user when they are a participant of the event', async () => {
    await createIn(delegated, [SELF, PAUL])

    expect(usersAsked()).toContain(SELF_ID)
    expect(lastBody().people).toHaveLength(3)
  })

  it('shows the owner by name, not as « vous »', async () => {
    ctx.respond = body =>
      answer(body, {
        exact: false,
        slots: [
          slot('2027-01-07T14:00:00+01:00', '2027-01-07T15:00:00+01:00', {
            missing: [body.people.find((p: Json) => p.self).id]
          })
        ]
      })
    await createIn(delegated, [PAUL])

    expect(
      await screen.findByText(/Pas disponible : .*Big/, {}, LONG)
    ).toBeVisible()
    expect(screen.queryByText(/Pas disponible : .*vous/)).toBeNull()
  })

  it('shows the signed-in user as « vous » when they organise', async () => {
    ctx.respond = body =>
      answer(body, {
        exact: false,
        slots: [
          slot('2027-01-07T14:00:00+01:00', '2027-01-07T15:00:00+01:00', {
            missing: [body.people.find((p: Json) => p.self).id]
          })
        ]
      })
    await openFinder([PAUL])

    expect(
      await screen.findByText(/Pas disponible : .*vous/, {}, LONG)
    ).toBeVisible()
  })

  it('fails with an error when the calendar of the owner cannot be read', async () => {
    ctx.extraPeople = [{ ...BOSS, hidden: true }]
    const user = await createIn(delegated, [PAUL], false)
    await user.click(finderButton())

    expect(await screen.findByRole('alert', {}, LONG)).toBeVisible()
    expect(screen.queryByRole('button', { name: /Utiliser/ })).toBeNull()
    expect(harnessCalls()).toHaveLength(0)
  })

  it('makes the signed-in user organise a team calendar', async () => {
    await createIn(team, [PAUL])
    const self = lastBody().people.find((p: Json) => p.self)

    expect(self.name).toBe('test')
    expect(usersAsked()).toContain(SELF_ID)
  })
})

describe('Trouver un créneau: no address leaves for the harness (C4, C12)', () => {
  const GUEST = 'guest@external.example.org'
  const OTHER = 'other@external.example.org'

  async function typeAddress(
    user: ReturnType<typeof userEvent.setup>,
    address: string
  ): Promise<void> {
    const input = screen.getByLabelText(fr.peopleSearch.label)
    await user.click(input)
    await user.type(input, `${address} `)
    await screen.findByText(address, {}, LONG)
  }

  it('sends no « @ » for typed addresses, and the form still shows them', async () => {
    const user = await setup([])
    await typeAddress(user, GUEST)
    await typeAddress(user, OTHER)
    await openFinderIn(user)

    expect(harnessCalls()[0].text).not.toContain('@')
    const names = lastBody().people.map((p: Json) => p.name)
    expect(new Set(names).size).toBe(names.length)

    await user.click(
      screen.getByRole('button', { name: 'Revenir au formulaire' })
    )
    expect(await screen.findByText(GUEST, {}, LONG)).toBeVisible()
    expect(screen.getByText(OTHER)).toBeVisible()
  })

  it('sends no « @ » for an attendee whose name is the address', async () => {
    const named: Person = {
      ...CLAIRE,
      name: 'claire@external.example.org'
    }
    const user = await setup([named])
    await openFinderIn(user)

    expect(harnessCalls()[0].text).not.toContain('@')
    await user.click(
      screen.getByRole('button', { name: 'Revenir au formulaire' })
    )
    expect(
      (await screen.findAllByText(named.name, {}, LONG)).length
    ).toBeGreaterThan(0)
  })

  it('sends no « @ » when the organizer has no name but an address', async () => {
    ctx.stateOver = {
      ...state,
      user: {
        ...state.user,
        organiserData: { cn: '', cal_address: 'test@test.com' }
      }
    }
    const user = await setup([NADIA])
    await openFinderIn(user)

    expect(harnessCalls()[0].text).not.toContain('@')
  })

  it('sends no « @ » when the name of the organizer is their address', async () => {
    ctx.stateOver = {
      ...state,
      user: {
        ...state.user,
        organiserData: { cn: 'test@test.com', cal_address: 'test@test.com' }
      }
    }
    const user = await setup([NADIA])
    await openFinderIn(user)

    expect(harnessCalls()[0].text).not.toContain('@')
  })

  it('cuts every name at 100 characters, the organizer included', async () => {
    const long: Person = { ...NADIA, name: `Zed ${'x'.repeat(150)}` }
    ctx.stateOver = {
      ...state,
      user: {
        ...state.user,
        organiserData: {
          cn: `Org ${'y'.repeat(150)}`,
          cal_address: 'test@test.com'
        }
      }
    }
    const user = await setup([long])
    await openFinderIn(user)

    const { people } = lastBody()
    expect(people).toHaveLength(2)
    for (const p of people) {
      expect(p.name.length).toBeGreaterThan(0)
      expect(p.name.length).toBeLessThanOrEqual(100)
    }
  })
})
