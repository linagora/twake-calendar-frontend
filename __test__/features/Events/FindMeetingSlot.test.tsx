import type { Mock } from 'vitest'
import * as eventThunks from '@common/features/Calendars/CalendarSlice'
import EventPopover from '@common/features/Events/EventModal'
import fr from '@common/locales/fr.json'
import { configureAuth, setTokenSet } from '@linagora/twake-oidc'
import { DateSelectInfo } from '@fullcalendar/react'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18n } from 'twake-i18n'
import { renderWithProviders } from '../../utils/Renderwithproviders'

const CALENDAR = 'https://calendar.example.com'
const HARNESS = 'https://harness.example.com'
const ELSEWHERE = 'https://elsewhere.example.com'

vi.hoisted(() => {
  window.CALENDAR_BASE_URL = 'https://calendar.example.com'
})

vi.mock('@linagora/twake-websocket', async () => ({
  __esModule: true,
  ...(await vi.importActual('@linagora/twake-websocket')),
  assertWebSocketAlive: vi.fn()
}))

/*
 * Need: docs of 2026-12-21 "Trouver un créneau" (Contrat, Calendar) and the
 * approved design Dialogue.dc.html (French copy). The only fake is the
 * network: the Calendar API, the harness at HARNESS_BASE_URL, and any other
 * origin. The form is driven through EventModal, by role and accessible name.
 *
 * The event is on Wednesday 2027-01-06, 10:00 to 11:00 in Europe/Paris, so the
 * window is the two weeks from Monday 2027-01-04 to Sunday 2027-01-17.
 */

type Json = Record<string, any>
type Call = {
  method: string
  url: URL
  headers: Headers
  text: string
  json: Json | null
}

type Person = {
  id?: string
  name: string
  email: string
  objectType: 'user' | 'contact'
  // busy ranges as the free/busy route of the calendar answers them (UTC),
  // with the title of the event the way a careless backend could leak it
  busy?: { start: string; end: string }[]
  // true: the calendar of this person cannot be read (no free/busy right)
  hidden?: boolean
}

const SELF_ID = '667037022b752d0026472254'
const SELF: Person = {
  id: SELF_ID,
  name: 'test',
  email: 'test@test.com',
  objectType: 'user',
  busy: [
    { start: '20270107T120000Z', end: '20270107T130000Z' },
    { start: '20270111T090000Z', end: '20270111T100000Z' }
  ]
}
const NADIA: Person = {
  id: 'u-nadia',
  name: 'Nadia Ferrand',
  email: 'nadia@example.com',
  objectType: 'user',
  // Wednesday 2027-01-06 10:00-11:00 in Paris: busy at the time of the form
  busy: [
    { start: '20270106T090000Z', end: '20270106T100000Z' },
    { start: '20270108T130000Z', end: '20270108T140000Z' },
    { start: '20270113T080000Z', end: '20270113T090000Z' }
  ]
}
const KARIM: Person = {
  id: 'u-karim',
  name: 'Karim Belaid',
  email: 'karim@example.com',
  objectType: 'user',
  hidden: true
}
const PAUL: Person = {
  id: 'u-paul',
  name: 'Paul Lemaire',
  email: 'paul@example.com',
  objectType: 'user',
  busy: []
}
const CLAIRE: Person = {
  name: 'Claire Dubois',
  email: 'claire@external.example.org',
  objectType: 'contact'
}

const SECRET_TITLE = 'Rendez-vous médecin de Nadia'
const SECRET_UID = 'uid-secret-8c1f'
const OWN_TITLE = 'Point lancement'
const OWN_DESCRIPTION = 'Ordre du jour confidentiel'

const toMs = (compact: string): number =>
  Date.parse(
    compact.replace(
      /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/,
      '$1-$2-$3T$4:$5:$6Z'
    )
  )

function overlapsFormTime(p: Person): boolean {
  const from = Date.parse('2027-01-06T09:00:00Z')
  const to = Date.parse('2027-01-06T10:00:00Z')
  return (p.busy ?? []).some(b => toMs(b.start) < to && toMs(b.end) > from)
}

type Respond = (body: Json, nth: number) => Response | Promise<Response>

const jsonResponse = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' }
  })

const idOf = (body: Json, name: RegExp): string =>
  body.people.find((p: Json) => name.test(p.name)).id

const slot = (
  start: string,
  end: string,
  extra: Partial<
    Record<'missing' | 'optionalMissing' | 'unknown' | 'chained', string[]>
  > = {}
): Json => ({
  start,
  end,
  missing: [],
  optionalMissing: [],
  unknown: [],
  chained: [],
  ...extra
})

const THREE_SLOTS = [
  slot('2027-01-07T14:00:00+01:00', '2027-01-07T15:00:00+01:00'),
  slot('2027-01-08T10:00:00+01:00', '2027-01-08T11:00:00+01:00'),
  slot('2027-01-06T14:30:00+01:00', '2027-01-06T15:30:00+01:00')
]

const answer = (body: Json, over: Json = {}): Response =>
  jsonResponse({
    understood: true,
    period: body.period,
    rules: body.rules,
    exact: true,
    slots: THREE_SLOTS,
    ...over
  })

let calls: Call[]
let directory: Person[]
let respond: Respond
let otherOrigin: ((call: Call) => Response) | null

const harnessCalls = (): Call[] =>
  calls.filter(
    c => c.method === 'POST' && c.url.href === `${HARNESS}/v1/meeting-slots`
  )
const harnessBodies = (): Json[] => harnessCalls().map(c => c.json as Json)
const lastBody = (): Json => harnessBodies().at(-1) as Json

async function route(call: Call): Promise<Response> {
  const { url, method } = call
  if (url.origin === HARNESS && url.pathname === '/v1/meeting-slots') {
    return respond(call.json as Json, harnessCalls().length - 1)
  }
  if (url.origin !== CALENDAR) {
    return otherOrigin ? otherOrigin(call) : jsonResponse({}, 404)
  }
  if (method === 'POST' && url.pathname === '/api/people/search') {
    const q = String(call.json?.q ?? '').toLowerCase()
    return jsonResponse(
      directory
        .filter(p => p.name.toLowerCase().includes(q))
        .map(p => ({
          id: p.id,
          objectType: p.objectType,
          emailAddresses: [{ value: p.email }],
          names: [{ displayName: p.name }]
        }))
    )
  }
  if (method === 'GET' && url.pathname === '/api/users') {
    const found = directory.find(p => p.email === url.searchParams.get('email'))
    return jsonResponse(found?.id ? [{ _id: found.id }] : [])
  }
  const home = url.pathname.match(/^\/dav\/calendars\/([^/]+)\.json$/)
  if (method === 'GET' && home) {
    return jsonResponse({
      _embedded: {
        'dav:calendar': [
          { _links: { self: { href: `/calendars/${home[1]}/${home[1]}` } } }
        ]
      }
    })
  }
  if (method === 'REPORT' && url.pathname.startsWith('/dav/calendars/')) {
    const id = url.pathname.split('/')[3]
    const person = [SELF, ...directory].find(p => p.id === id)
    const busy = person ? overlapsFormTime(person) : false
    return jsonResponse({
      data: [
        'vcalendar',
        [],
        [
          [
            'vfreebusy',
            busy
              ? [['freebusy', {}, 'period', '2027-01-06T09:00:00Z/PT1H']]
              : [],
            []
          ]
        ]
      ]
    })
  }
  if (method === 'POST' && url.pathname === '/dav/calendars/freebusy') {
    const ids: string[] = call.json?.users ?? []
    return jsonResponse({
      start: call.json?.start,
      end: call.json?.end,
      users: ids.flatMap(id => {
        const p = [SELF, ...directory].find(x => x.id === id)
        if (!p) return []
        return [
          {
            id,
            calendars: p.hidden
              ? []
              : [
                  {
                    id: 'events',
                    busy: (p.busy ?? []).map(b => ({
                      uid: SECRET_UID,
                      summary: SECRET_TITLE,
                      ...b
                    }))
                  }
                ]
          }
        ]
      })
    })
  }
  return jsonResponse({}, 404)
}

function installNetwork(): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const request =
        input instanceof Request ? input : new Request(input, init)
      const text = await request.clone().text()
      let json: Json | null = null
      try {
        json = text ? JSON.parse(text) : null
      } catch {
        json = null
      }
      const call: Call = {
        method: request.method,
        url: new URL(request.url),
        headers: request.headers,
        text,
        json
      }
      calls.push(call)
      return route(call)
    })
  )
}

const defaultRange = {
  startStr: '2027-01-06T10:00',
  endStr: '2027-01-06T11:00',
  start: new Date('2027-01-06T10:00'),
  end: new Date('2027-01-06T11:00'),
  allDay: false,
  resource: undefined
} as unknown as DateSelectInfo

const state = {
  user: {
    userData: {
      sub: 'test',
      email: 'test@test.com',
      sid: 'sid',
      openpaasId: SELF_ID
    },
    organiserData: { cn: 'test', cal_address: 'test@test.com' }
  },
  settings: { timeZone: 'Europe/Paris', language: 'fr' },
  calendars: {
    list: {
      [`${SELF_ID}/cal1`]: {
        id: `${SELF_ID}/cal1`,
        name: 'Calendar 1',
        color: '#FF0000',
        owner: { emails: ['test@test.com'] }
      }
    },
    pending: false
  }
}

const onClose = vi.fn()

function renderModal(
  range: DateSelectInfo = defaultRange
): ReturnType<typeof userEvent.setup> {
  const user = userEvent.setup()
  renderWithProviders(
    <I18n
      lang="fr"
      dictRequire={() => fr}
      polyglot={undefined}
      context={undefined}
      overrides={undefined}
    >
      <EventPopover
        open={true}
        onClose={onClose}
        selectedRange={range}
        setSelectedRange={vi.fn()}
        calendarRef={{ current: { select: vi.fn() } } as any}
      />
    </I18n>,
    state as any
  )
  return user
}

const LONG = { timeout: 5000 }

async function addParticipant(
  user: ReturnType<typeof userEvent.setup>,
  person: Person
): Promise<void> {
  const input = screen.getByLabelText(fr.peopleSearch.label)
  await user.click(input)
  await user.type(input, person.name.split(' ')[0])
  await user.click(await screen.findByText(person.name, {}, LONG))
  await screen.findAllByText(person.name, {}, LONG)
}

const finderButton = (): HTMLElement =>
  screen.getByRole('button', { name: 'Trouver un créneau' })

async function setup(
  people: Person[] = [NADIA],
  range: DateSelectInfo = defaultRange
): Promise<ReturnType<typeof userEvent.setup>> {
  directory = [NADIA, KARIM, PAUL, CLAIRE]
  const user = renderModal(range)
  for (const p of people) await addParticipant(user, p)
  return user
}

async function openFinder(
  people: Person[] = [NADIA],
  range: DateSelectInfo = defaultRange
): Promise<ReturnType<typeof userEvent.setup>> {
  const user = await setup(people, range)
  await user.click(finderButton())
  await screen.findByRole('heading', { name: 'Trouver un créneau' }, LONG)
  await waitFor(() => expect(harnessCalls().length).toBeGreaterThan(0), LONG)
  return user
}

const slotButton = (re: RegExp): HTMLElement =>
  screen.getByRole('button', { name: re })

const instants = (list: { start: string; end: string }[]): number[][] =>
  list
    .map(b => [Date.parse(b.start), Date.parse(b.end)])
    .sort((a, b) => a[0] - b[0])

const asInstants = (list: { start: string; end: string }[]): number[][] =>
  list.map(b => [toMs(b.start), toMs(b.end)]).sort((a, b) => a[0] - b[0])

beforeEach(() => {
  sessionStorage.clear()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-21T09:00:00.000Z'))
  calls = []
  otherOrigin = null
  respond = body => answer(body)
  ;(window as any).HARNESS_BASE_URL = HARNESS
  configureAuth({
    ssoUrl: 'https://sso.example.com',
    clientId: 'calendar',
    scope: 'openid',
    redirectUri: `${CALENDAR}/callback`,
    postLogoutRedirectUri: CALENDAR,
    apiUrl: CALENDAR
  })
  setTokenSet({ access_token: 'user-token' })
  installNetwork()
})

afterEach(() => {
  delete (window as any).HARNESS_BASE_URL
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('Trouver un créneau: the button', () => {
  it('shows nothing and leaves the form as it was when the app has no HARNESS_BASE_URL', async () => {
    delete (window as any).HARNESS_BASE_URL
    await setup([NADIA])

    expect(
      screen.queryByRole('button', { name: /trouver un créneau/i })
    ).not.toBeInTheDocument()
    expect(screen.getByLabelText(fr.event.form.title)).toBeInTheDocument()
    expect(screen.getByText('Nadia Ferrand')).toBeInTheDocument()
    expect(harnessCalls()).toHaveLength(0)
  })

  it('shows no button while nobody but the organizer is invited', () => {
    renderModal()

    expect(
      screen.queryByRole('button', { name: /trouver un créneau/i })
    ).not.toBeInTheDocument()
  })

  it('shows the button with one other participant, and says everybody is free', async () => {
    await setup([PAUL])

    expect(finderButton()).toBeInTheDocument()
    expect(
      await screen.findByText('Tout le monde est libre.', {}, LONG)
    ).toBeVisible()
  })

  it('says who is not available at the chosen time', async () => {
    await setup([NADIA])

    expect(
      await screen.findByText(
        /Pas disponible à cette heure : .*Nadia/,
        {},
        LONG
      )
    ).toBeVisible()
    expect(
      screen.queryByText('Tout le monde est libre.')
    ).not.toBeInTheDocument()
  })

  it('does not call the harness before the user opens the finder', async () => {
    await setup([NADIA])
    await screen.findByText(/Pas disponible à cette heure/, {}, LONG)

    expect(harnessCalls()).toHaveLength(0)
  })
})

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
    const freebusy = calls.filter(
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

describe('Trouver un créneau: choosing a slot', () => {
  it('lists the slots the harness found, three at most', async () => {
    await openFinder([NADIA])

    expect(
      await screen.findByRole(
        'button',
        { name: /Jeudi 7 janvier.*14:00 à 15:00/ },
        LONG
      )
    ).toBeVisible()
    expect(
      screen.getByRole('button', { name: /Vendredi 8 janvier.*10:00 à 11:00/ })
    ).toBeVisible()
    expect(
      screen.getByRole('button', { name: /Mercredi 6 janvier.*14:30 à 15:30/ })
    ).toBeVisible()
    expect(screen.getByText('Les 3 meilleurs créneaux')).toBeVisible()
  })

  it('fills start and end in the timezone of the event and keeps the rest of the form', async () => {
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
    await user.click(
      await screen.findByRole(
        'button',
        { name: /Vendredi 8 janvier.*10:00 à 11:00/ },
        LONG
      )
    )
    await user.click(
      screen.getByRole('button', { name: 'Utiliser ce créneau' })
    )

    expect(
      await screen.findByRole('button', { name: 'Changer de créneau' }, LONG)
    ).toBeVisible()
    expect(screen.getByLabelText(fr.event.form.title)).toHaveValue(OWN_TITLE)
    expect(screen.getByLabelText(fr.event.form.description)).toHaveValue(
      OWN_DESCRIPTION
    )
    expect(screen.getByText('Nadia Ferrand')).toBeInTheDocument()

    const saved = await save()
    expect(saved.title).toBe(OWN_TITLE)
    expect(saved.description).toBe(OWN_DESCRIPTION)
    expect(saved.timezone).toBe('Europe/Paris')
    expect(Date.parse(saved.start)).toBe(
      Date.parse('2027-01-08T10:00:00+01:00')
    )
    expect(Date.parse(saved.end)).toBe(Date.parse('2027-01-08T11:00:00+01:00'))
    expect(saved.attendee.map((a: Json) => a.cal_address)).toContain(
      'nadia@example.com'
    )
  })

  it('uses the first slot when the user confirms without choosing', async () => {
    const user = await openFinder([NADIA])
    await screen.findByRole('button', { name: /Jeudi 7 janvier/ }, LONG)
    await user.click(
      screen.getByRole('button', { name: 'Utiliser ce créneau' })
    )

    const saved = await save()
    expect(Date.parse(saved.start)).toBe(
      Date.parse('2027-01-07T14:00:00+01:00')
    )
    expect(Date.parse(saved.end)).toBe(Date.parse('2027-01-07T15:00:00+01:00'))
  })

  it('marks the chosen slot as pressed, one at a time', async () => {
    const user = await openFinder([NADIA])
    const second = await screen.findByRole(
      'button',
      { name: /Vendredi 8 janvier/ },
      LONG
    )
    await user.click(second)

    expect(second).toHaveAttribute('aria-pressed', 'true')
    expect(slotButton(/Jeudi 7 janvier/)).toHaveAttribute(
      'aria-pressed',
      'false'
    )
  })

  it('shows the day of the chosen slot with the calendars of everybody', async () => {
    await openFinder([NADIA])
    await screen.findByRole('button', { name: /Jeudi 7 janvier/ }, LONG)

    expect(screen.getByText('De 9 h à 18 h, occupé en gris')).toBeVisible()
    expect(screen.getByText('Nadia')).toBeVisible()
  })
})

describe('Trouver un créneau: going back', () => {
  it.each([
    ['the back arrow', { name: 'Revenir au formulaire' }],
    ['Annuler', { name: 'Annuler' }]
  ])('leaves the form unchanged with %s', async (_label, query) => {
    const user = await openFinder([NADIA])
    await screen.findByRole('button', { name: /Jeudi 7 janvier/ }, LONG)
    await user.click(screen.getByRole('button', { name: /Vendredi 8 janvier/ }))
    await user.click(screen.getByRole('button', query))

    expect(
      await screen.findByRole('button', { name: 'Trouver un créneau' }, LONG)
    ).toBeVisible()
    expect(
      screen.queryByRole('button', { name: 'Changer de créneau' })
    ).toBeNull()
    expect(screen.getByText('Nadia Ferrand')).toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()

    const saved = await save()
    expect(Date.parse(saved.start)).toBe(
      Date.parse('2027-01-06T10:00:00+01:00')
    )
    expect(Date.parse(saved.end)).toBe(Date.parse('2027-01-06T11:00:00+01:00'))
  })

  it('is reachable from the keyboard', async () => {
    const user = await openFinder([NADIA])
    const back = screen.getByRole('button', { name: 'Revenir au formulaire' })
    back.focus()
    await user.keyboard('{Enter}')

    expect(
      await screen.findByRole('button', { name: 'Trouver un créneau' }, LONG)
    ).toBeVisible()
  })
})

describe('Trouver un créneau: refining the search', () => {
  it('sends the chosen duration, and marks it pressed', async () => {
    const user = await openFinder([NADIA])
    await screen.findByRole('button', { name: /Jeudi 7 janvier/ }, LONG)

    expect(screen.getByRole('button', { name: '1 h' })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    await user.click(screen.getByRole('button', { name: '1 h 30' }))

    await waitFor(() => expect(harnessCalls()).toHaveLength(2), LONG)
    expect(lastBody().rules.durationMinutes).toBe(90)
    expect(screen.getByRole('button', { name: '1 h 30' })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    expect(lastBody().message).toBeNull()

    await user.click(screen.getByRole('button', { name: '30 min' }))
    await waitFor(() => expect(harnessCalls()).toHaveLength(3), LONG)
    expect(lastBody().rules.durationMinutes).toBe(30)
  })

  it('sends the other week when the user picks it', async () => {
    const user = await openFinder([NADIA])
    await screen.findByRole('button', { name: /Jeudi 7 janvier/ }, LONG)

    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Semaine' }),
      '1'
    )

    await waitFor(() => expect(harnessCalls()).toHaveLength(2), LONG)
    expect(lastBody().period.start).toBe('2027-01-11')
    expect(lastBody().horizon).toEqual({
      start: '2027-01-04',
      end: '2027-01-17'
    })
  })

  it('sends the typed sentence as the message', async () => {
    const user = await openFinder([NADIA])
    await screen.findByRole('button', { name: /Jeudi 7 janvier/ }, LONG)

    await user.type(
      screen.getByRole('textbox', { name: 'Préciser la demande' }),
      'plutôt le matin, pas vendredi'
    )
    await user.click(screen.getByRole('button', { name: 'Préciser' }))

    await waitFor(() => expect(harnessCalls()).toHaveLength(2), LONG)
    expect(lastBody().message).toBe('plutôt le matin, pas vendredi')
  })

  it('sends the sentence with the Enter key', async () => {
    const user = await openFinder([NADIA])
    await screen.findByRole('button', { name: /Jeudi 7 janvier/ }, LONG)

    await user.type(
      screen.getByRole('textbox', { name: 'Préciser la demande' }),
      'pas vendredi{Enter}'
    )

    await waitFor(() => expect(harnessCalls()).toHaveLength(2), LONG)
    expect(lastBody().message).toBe('pas vendredi')
  })

  it('does not call the harness for an empty sentence', async () => {
    const user = await openFinder([NADIA])
    await screen.findByRole('button', { name: /Jeudi 7 janvier/ }, LONG)

    await user.click(screen.getByRole('button', { name: 'Préciser' }))

    expect(harnessCalls()).toHaveLength(1)
  })

  describe('with the rules the harness read', () => {
    beforeEach(() => {
      respond = (body, nth) =>
        nth === 0
          ? answer(body)
          : answer(body, {
              rules: {
                ...body.rules,
                dayPart: body.message ? 'morning' : body.rules.dayPart,
                excludedDays: body.message
                  ? ['2027-01-08']
                  : body.rules.excludedDays,
                optional: body.message
                  ? [idOf(body, /Paul/)]
                  : body.rules.optional
              }
            })
    })

    async function sentence(
      user: ReturnType<typeof userEvent.setup>
    ): Promise<void> {
      await screen.findByRole('button', { name: /Jeudi 7 janvier/ }, LONG)
      await user.type(
        screen.getByRole('textbox', { name: 'Préciser la demande' }),
        'le matin, pas vendredi, Paul est facultatif{Enter}'
      )
      await screen.findByRole('button', { name: 'Retirer : Le matin' }, LONG)
    }

    it('shows each rule as a removable tag', async () => {
      const user = await openFinder([NADIA, PAUL])
      await sentence(user)

      expect(
        screen.getByRole('button', { name: 'Retirer : Pas vendredi' })
      ).toBeVisible()
      expect(
        screen.getByRole('button', {
          name: /^Retirer : Présence de Paul.* facultative$/
        })
      ).toBeVisible()
    })

    it('keeps the rules for the next requests, without asking the model again', async () => {
      const user = await openFinder([NADIA, PAUL])
      await sentence(user)
      await user.click(screen.getByRole('button', { name: '30 min' }))

      await waitFor(() => expect(harnessCalls()).toHaveLength(3), LONG)
      expect(lastBody().message).toBeNull()
      expect(lastBody().rules).toMatchObject({
        durationMinutes: 30,
        dayPart: 'morning',
        excludedDays: ['2027-01-08'],
        optional: [idOf(lastBody(), /Paul/)]
      })
    })

    it('searches again without the rule the user removes', async () => {
      const user = await openFinder([NADIA, PAUL])
      await sentence(user)
      await user.click(
        screen.getByRole('button', { name: 'Retirer : Pas vendredi' })
      )

      await waitFor(() => expect(harnessCalls()).toHaveLength(3), LONG)
      expect(lastBody().message).toBeNull()
      expect(lastBody().rules.excludedDays).toEqual([])
      expect(lastBody().rules.dayPart).toBe('morning')
      await waitFor(() =>
        expect(
          screen.queryByRole('button', { name: 'Retirer : Pas vendredi' })
        ).toBeNull()
      )
    })

    it('removes the day part with its own tag', async () => {
      const user = await openFinder([NADIA, PAUL])
      await sentence(user)
      await user.click(
        screen.getByRole('button', { name: 'Retirer : Le matin' })
      )

      await waitFor(() => expect(harnessCalls()).toHaveLength(3), LONG)
      expect(lastBody().rules.dayPart).toBeNull()
      expect(lastBody().rules.optional).toEqual([idOf(lastBody(), /Paul/)])
    })
  })

  it('never lets an older answer replace a newer one', async () => {
    const pending: Array<(r: Response) => void> = []
    respond = body =>
      new Promise<Response>(resolve => {
        pending.push(() =>
          resolve(
            answer(body, {
              slots:
                body.rules.durationMinutes === 90
                  ? [
                      slot(
                        '2027-01-07T16:00:00+01:00',
                        '2027-01-07T17:30:00+01:00'
                      )
                    ]
                  : THREE_SLOTS
            })
          )
        )
      })
    const user = await openFinder([NADIA])
    await user.click(screen.getByRole('button', { name: '1 h 30' }))
    await waitFor(() => expect(harnessCalls()).toHaveLength(2), LONG)

    pending[1]('' as any)
    expect(
      await screen.findByRole('button', { name: /16:00 à 17:30/ }, LONG)
    ).toBeVisible()
    pending[0]('' as any)
    await new Promise(r => setTimeout(r, 100))

    expect(screen.getByRole('button', { name: /16:00 à 17:30/ })).toBeVisible()
    expect(screen.queryByRole('button', { name: /14:00 à 15:00/ })).toBeNull()
  })

  it('shows a waiting state while the harness answers', async () => {
    let release: () => void = () => {}
    respond = body =>
      new Promise<Response>(resolve => {
        release = () => resolve(answer(body))
      })
    await openFinder([NADIA])

    expect(screen.queryByRole('button', { name: /14:00 à 15:00/ })).toBeNull()
    expect(
      screen.getByRole('progressbar') ??
        screen.getByText(/recherche|chargement/i)
    ).toBeVisible()
    release()
    expect(
      await screen.findByRole('button', { name: /14:00 à 15:00/ }, LONG)
    ).toBeVisible()
  })
})

describe('Trouver un créneau: what the search can say', () => {
  it('offers the exits when nobody is free together, and still lets the user use a close slot', async () => {
    respond = body =>
      answer(body, {
        exact: false,
        slots: [
          slot('2027-01-07T14:00:00+01:00', '2027-01-07T15:00:00+01:00', {
            missing: [idOf(body, /Nadia/)]
          })
        ]
      })
    const user = await openFinder([NADIA])

    expect(
      await screen.findByText(
        /Aucun créneau d'1 h pour tous\. Les plus proches/,
        {},
        LONG
      )
    ).toBeVisible()
    expect(screen.getByText(/Pas disponible : .*Nadia/)).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'Passer à 30 min' })
    ).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'Chercher la semaine suivante' })
    ).toBeVisible()

    await user.click(
      screen.getByRole('button', { name: 'Utiliser quand même' })
    )
    const saved = await save()
    expect(Date.parse(saved.start)).toBe(
      Date.parse('2027-01-07T14:00:00+01:00')
    )
  })

  it('searches again with a shorter duration from the exit', async () => {
    respond = (body, nth) =>
      nth === 0
        ? answer(body, {
            exact: false,
            slots: [
              slot('2027-01-07T14:00:00+01:00', '2027-01-07T15:00:00+01:00', {
                missing: [idOf(body, /Nadia/)]
              })
            ]
          })
        : answer(body)
    const user = await openFinder([NADIA])
    await user.click(
      await screen.findByRole('button', { name: 'Passer à 30 min' }, LONG)
    )

    await waitFor(() => expect(harnessCalls()).toHaveLength(2), LONG)
    expect(lastBody().rules.durationMinutes).toBe(30)
  })

  it('searches the next week from the exit', async () => {
    respond = (body, nth) =>
      nth === 0 ? answer(body, { exact: false, slots: [] }) : answer(body)
    const user = await openFinder([NADIA])
    await user.click(
      await screen.findByRole(
        'button',
        { name: 'Chercher la semaine suivante' },
        LONG
      )
    )

    await waitFor(() => expect(harnessCalls()).toHaveLength(2), LONG)
    expect(lastBody().period.start).toBe('2027-01-11')
  })

  it('says to remove a precision when no slot is left, with nothing to confirm', async () => {
    respond = body => answer(body, { exact: false, slots: [] })
    await openFinder([NADIA])

    expect(
      await screen.findByText(
        'Aucun créneau avec ces précisions. Retirez-en une.',
        {},
        LONG
      )
    ).toBeVisible()
    expect(screen.queryByRole('button', { name: /Utiliser/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'Annuler' })).toBeVisible()
  })

  it('says a calendar is not visible, and to confirm with that person', async () => {
    respond = body =>
      answer(body, {
        slots: THREE_SLOTS.map(s => ({ ...s, unknown: [idOf(body, /Karim/)] }))
      })
    await openFinder([NADIA, KARIM])

    expect(
      await screen.findByText(/à confirmer avec .*Karim/, {}, LONG)
    ).toBeVisible()
    expect(screen.getAllByText('Agenda non visible').length).toBeGreaterThan(0)
    expect(
      screen.getByRole('button', { name: 'Utiliser ce créneau' })
    ).toBeVisible()
  })

  it('says in the form when a participant calendar is not visible', async () => {
    await setup([NADIA, CLAIRE])

    expect(
      await screen.findByText(/Agenda de .*Claire.* non visible/, {}, LONG)
    ).toBeVisible()
  })

  it('says the sentence was not understood and still shows the slots', async () => {
    respond = (body, nth) =>
      nth === 0 ? answer(body) : answer(body, { understood: false })
    const user = await openFinder([NADIA])
    await screen.findByRole('button', { name: /Jeudi 7 janvier/ }, LONG)
    await user.type(
      screen.getByRole('textbox', { name: 'Préciser la demande' }),
      'blabla{Enter}'
    )

    expect(
      await screen.findByText(/Je n'ai pas compris/, {}, LONG)
    ).toBeVisible()
    expect(
      screen.getByRole('button', { name: /Jeudi 7 janvier/ })
    ).toBeVisible()
    expect(screen.queryByRole('button', { name: /^Retirer/ })).toBeNull()
  })

  it.each([
    [
      '503 model unavailable',
      () => jsonResponse({ error: 'model unavailable' }, 503)
    ],
    [
      'a network error',
      () => {
        throw new TypeError('Failed to fetch')
      }
    ]
  ])(
    'says what went wrong on %s and offers to retry',
    async (_name, failure) => {
      let failing = true
      respond = body => (failing ? failure() : answer(body))
      const user = await openFinder([NADIA])

      expect(await screen.findByRole('alert', {}, LONG)).toBeVisible()
      expect(screen.queryByRole('button', { name: /Utiliser/ })).toBeNull()
      const before = harnessCalls().length

      failing = false
      await user.click(screen.getByRole('button', { name: /réessayer/i }))

      await waitFor(() => expect(harnessCalls()).toHaveLength(before + 1), LONG)
      expect(
        await screen.findByRole('button', { name: /Jeudi 7 janvier/ }, LONG)
      ).toBeVisible()
      expect(screen.queryByRole('alert')).toBeNull()
    }
  )

  it('keeps the form usable after a failure of the harness', async () => {
    respond = () => jsonResponse({ error: 'model unavailable' }, 503)
    const user = await openFinder([NADIA])
    await screen.findByRole('alert', {}, LONG)

    await user.click(
      screen.getByRole('button', { name: 'Revenir au formulaire' })
    )
    await user.type(screen.getByLabelText(fr.event.form.title), OWN_TITLE)
    const saved = await save()

    expect(saved.title).toBe(OWN_TITLE)
    expect(Date.parse(saved.start)).toBe(
      Date.parse('2027-01-06T10:00:00+01:00')
    )
  })
})

describe('Trouver un créneau: the token', () => {
  it('goes to HARNESS_BASE_URL and to no other origin because of this feature', async () => {
    otherOrigin = () => jsonResponse({})
    const user = await openFinder([NADIA, CLAIRE])
    await user.click(screen.getByRole('button', { name: '1 h 30' }))
    await waitFor(() => expect(harnessCalls()).toHaveLength(2), LONG)

    for (const c of harnessCalls()) {
      expect(c.headers.get('Authorization')).toBe('Bearer user-token')
    }
    const foreign = calls.filter(
      c => c.url.origin !== HARNESS && c.url.origin !== CALENDAR
    )
    for (const c of foreign) {
      expect(c.headers.get('Authorization')).toBeNull()
    }
    expect(JSON.stringify(calls.map(c => c.text))).not.toContain('user-token')
  })

  it('does not send the token to the harness while the setting is absent', async () => {
    delete (window as any).HARNESS_BASE_URL
    await setup([NADIA])
    await screen.findByRole('img', { name: fr.event.freeBusy.busy }, LONG)

    expect(calls.filter(c => c.url.origin === HARNESS)).toHaveLength(0)
  })
})

describe('Trouver un créneau: names and keyboard', () => {
  it('names every control of the finder', async () => {
    await openFinder([NADIA])
    await screen.findByRole('button', { name: /Jeudi 7 janvier/ }, LONG)

    const dialog = screen.getByRole('dialog')
    for (const name of [
      'Revenir au formulaire',
      '30 min',
      '1 h',
      '1 h 30',
      'Préciser',
      'Annuler',
      'Utiliser ce créneau'
    ]) {
      expect(within(dialog).getByRole('button', { name })).toBeVisible()
    }
    expect(
      within(dialog).getByRole('combobox', { name: 'Semaine' })
    ).toBeVisible()
    expect(
      within(dialog).getByRole('textbox', { name: 'Préciser la demande' })
    ).toBeVisible()
    expect(
      within(dialog).getByRole('heading', { name: 'Trouver un créneau' })
    ).toBeVisible()
  })

  it('opens the finder and chooses a slot with the keyboard only', async () => {
    const user = await setup([NADIA])
    finderButton().focus()
    await user.keyboard('{Enter}')
    const second = await screen.findByRole(
      'button',
      { name: /Vendredi 8 janvier/ },
      LONG
    )
    second.focus()
    await user.keyboard(' ')
    expect(second).toHaveAttribute('aria-pressed', 'true')

    screen.getByRole('button', { name: 'Utiliser ce créneau' }).focus()
    await user.keyboard('{Enter}')

    expect(
      await screen.findByRole('button', { name: 'Changer de créneau' }, LONG)
    ).toBeVisible()
  })
})

const FIRST = /Jeudi 7 janvier/

describe('Trouver un créneau: the period the harness read', () => {
  const WEEK_2 = { start: '2027-01-11', end: '2027-01-17' }
  const WEEK_1 = { start: '2027-01-04', end: '2027-01-10' }
  const MON_TO_WED = { start: '2027-01-04', end: '2027-01-06' }

  async function ask(
    user: ReturnType<typeof userEvent.setup>,
    text: string
  ): Promise<void> {
    await screen.findByRole('button', { name: FIRST }, LONG)
    await user.type(
      screen.getByRole('textbox', { name: 'Préciser la demande' }),
      `${text}{Enter}`
    )
    await waitFor(() => expect(harnessCalls()).toHaveLength(2), LONG)
  }

  const weekSelect = (): HTMLElement =>
    screen.getByRole('combobox', { name: 'Semaine' })

  it('shows the week of the period read in the sentence', async () => {
    respond = (body, nth) =>
      nth === 0 ? answer(body) : answer(body, { period: WEEK_2 })
    const user = await openFinder([NADIA])
    await ask(user, 'la semaine suivante')

    await waitFor(() => expect(weekSelect()).toHaveValue('1'), LONG)
  })

  it('sends that period with the next request, a new duration', async () => {
    respond = (body, nth) =>
      nth === 0 ? answer(body) : answer(body, { period: WEEK_2 })
    const user = await openFinder([NADIA])
    await ask(user, 'la semaine suivante')
    await user.click(screen.getByRole('button', { name: '1 h 30' }))

    await waitFor(() => expect(harnessCalls()).toHaveLength(3), LONG)
    expect(lastBody().period).toEqual(WEEK_2)
    expect(lastBody().message).toBeNull()
  })

  it('sends that period when a tag is removed', async () => {
    respond = (body, nth) =>
      nth === 0
        ? answer(body)
        : answer(body, {
            period: WEEK_2,
            rules: { ...body.rules, dayPart: 'morning' }
          })
    const user = await openFinder([NADIA])
    await ask(user, 'le matin de la semaine suivante')
    await user.click(
      await screen.findByRole('button', { name: 'Retirer : Le matin' }, LONG)
    )

    await waitFor(() => expect(harnessCalls()).toHaveLength(3), LONG)
    expect(lastBody().period).toEqual(WEEK_2)
    expect(lastBody().rules.dayPart).toBeNull()
  })

  it('sends a period narrower than a week with the next request', async () => {
    respond = (body, nth) =>
      nth === 0 ? answer(body) : answer(body, { period: MON_TO_WED })
    const user = await openFinder([NADIA])
    await ask(user, 'du lundi au mercredi')
    await user.click(screen.getByRole('button', { name: '30 min' }))

    await waitFor(() => expect(harnessCalls()).toHaveLength(3), LONG)
    expect(lastBody().period).toEqual(MON_TO_WED)
  })

  it('shows a period narrower than a week as a removable tag that restores the whole week', async () => {
    respond = (body, nth) =>
      nth === 0 ? answer(body) : answer(body, { period: MON_TO_WED })
    const user = await openFinder([NADIA])
    await ask(user, 'du lundi au mercredi')

    const tag = await screen.findByRole(
      'button',
      { name: /^Retirer : .*lundi.*mercredi/i },
      LONG
    )
    await user.click(tag)

    await waitFor(() => expect(harnessCalls()).toHaveLength(3), LONG)
    expect(lastBody().period).toEqual(WEEK_1)
    expect(lastBody().message).toBeNull()
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: /^Retirer : .*lundi.*mercredi/i })
      ).toBeNull()
    )
    expect(weekSelect()).toHaveValue('0')
  })

  it('replaces the period when the user chooses a week by hand', async () => {
    respond = (body, nth) =>
      nth === 0 ? answer(body) : answer(body, { period: MON_TO_WED })
    const user = await openFinder([NADIA])
    await ask(user, 'du lundi au mercredi')
    await screen.findByRole('button', { name: /^Retirer : /i }, LONG)

    await user.selectOptions(weekSelect(), '1')

    await waitFor(() => expect(harnessCalls()).toHaveLength(3), LONG)
    expect(lastBody().period).toEqual(WEEK_2)
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: /^Retirer : .*lundi.*mercredi/i })
      ).toBeNull()
    )
  })
})

describe('Trouver un créneau: the free/busy request of the calendar', () => {
  it('carries the timezone of the event, so all-day events are read there', async () => {
    await openFinder([NADIA])
    const freebusy = calls.filter(
      c => c.method === 'POST' && c.url.pathname === '/dav/calendars/freebusy'
    )

    expect(freebusy.length).toBeGreaterThan(0)
    for (const c of freebusy) {
      expect(c.json?.timezone).toBe('Europe/Paris')
    }
  })
})

describe('Trouver un créneau: why a slot is proposed', () => {
  const crowd = [NADIA, PAUL, KARIM]
  const withSlot = (pick: (body: Json) => Json) => {
    respond = body =>
      answer(body, {
        slots: [
          slot(
            '2027-01-07T14:00:00+01:00',
            '2027-01-07T15:00:00+01:00',
            pick(body)
          )
        ]
      })
  }

  it('names one person who has no break', async () => {
    withSlot(body => ({ chained: [idOf(body, /Nadia/)] }))
    await openFinder(crowd)

    expect(
      await screen.findByText('Sans pause pour Nadia', {}, LONG)
    ).toBeVisible()
  })

  it('names two people who have no break', async () => {
    withSlot(body => ({ chained: [idOf(body, /Nadia/), idOf(body, /Paul/)] }))
    await openFinder(crowd)

    expect(
      await screen.findByText('Sans pause pour Nadia et Paul', {}, LONG)
    ).toBeVisible()
  })

  it('counts the people when more than two have no break', async () => {
    withSlot(body => ({
      chained: [idOf(body, /Nadia/), idOf(body, /Paul/), idOf(body, /Karim/)]
    }))
    await openFinder(crowd)

    expect(
      await screen.findByText('Sans pause pour 3 personnes', {}, LONG)
    ).toBeVisible()
  })

  it('says everybody when nobody has a break', async () => {
    withSlot(body => ({ chained: body.people.map((p: Json) => p.id) }))
    await openFinder(crowd)

    expect(
      await screen.findByText('Sans pause pour tout le monde', {}, LONG)
    ).toBeVisible()
  })

  it('says whose presence is optional when they are away', async () => {
    withSlot(body => ({ optionalMissing: [idOf(body, /Paul/)] }))
    await openFinder(crowd)

    expect(
      await screen.findByText('Sans Paul, présence facultative', {}, LONG)
    ).toBeVisible()
  })
})

describe('Trouver un créneau: Escape', () => {
  it('returns to the form without closing the dialog, and gives the focus back to the button', async () => {
    const user = await openFinder([NADIA])
    await screen.findByRole('button', { name: FIRST }, LONG)

    await user.keyboard('{Escape}')

    const button = await screen.findByRole(
      'button',
      { name: 'Trouver un créneau' },
      LONG
    )
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog')).toBeVisible()
    await waitFor(() => expect(button).toHaveFocus())
  })
})

describe('Trouver un créneau: an all-day event', () => {
  const allDayRange = {
    startStr: '2027-01-06',
    endStr: '2027-01-07',
    start: new Date('2027-01-06T00:00'),
    end: new Date('2027-01-07T00:00'),
    allDay: true,
    resource: undefined
  } as unknown as DateSelectInfo

  it('searches for an hour by default', async () => {
    await openFinder([NADIA], allDayRange)

    expect(lastBody().rules.durationMinutes).toBe(60)
  })

  it('turns all-day off and sets both times when a slot is used', async () => {
    const user = await openFinder([NADIA], allDayRange)
    await user.click(
      await screen.findByRole(
        'button',
        { name: /Vendredi 8 janvier.*10:00 à 11:00/ },
        LONG
      )
    )
    await user.click(
      screen.getByRole('button', { name: 'Utiliser ce créneau' })
    )
    await screen.findByRole('button', { name: 'Changer de créneau' }, LONG)

    const saved = await save()
    expect(saved.allday).toBe(false)
    expect(saved.timezone).toBe('Europe/Paris')
    expect(Date.parse(saved.start)).toBe(
      Date.parse('2027-01-08T10:00:00+01:00')
    )
    expect(Date.parse(saved.end)).toBe(Date.parse('2027-01-08T11:00:00+01:00'))
  })
})

describe('Trouver un créneau: too many requests', () => {
  it('says so with its own message, and retries', async () => {
    let limited = true
    respond = body =>
      limited ? jsonResponse({ error: 'rate limited' }, 429) : answer(body)
    const user = await openFinder([NADIA])

    const alert = await screen.findByRole('alert', {}, LONG)
    expect(alert).toHaveTextContent(
      'Trop de demandes pour le moment. Réessayez dans une minute.'
    )
    expect(alert).not.toHaveTextContent("La recherche n'a pas abouti.")
    const before = harnessCalls().length

    limited = false
    await user.click(screen.getByRole('button', { name: 'Réessayer' }))

    await waitFor(() => expect(harnessCalls()).toHaveLength(before + 1), LONG)
    expect(
      await screen.findByRole('button', { name: FIRST }, LONG)
    ).toBeVisible()
  })

  it('keeps the other failures on their own message', async () => {
    respond = () => jsonResponse({ error: 'model unavailable' }, 503)
    await openFinder([NADIA])

    expect(await screen.findByRole('alert', {}, LONG)).toHaveTextContent(
      "La recherche n'a pas abouti."
    )
  })
})

async function save(): Promise<Json> {
  const spy = vi
    .spyOn(eventThunks, 'putEvent')
    .mockImplementation((payload: any) => {
      const promise = Promise.resolve(payload)
      ;(promise as any).unwrap = () => promise
      return () => promise as any
    }) as unknown as Mock
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: fr.actions.save }))
  await waitFor(() => expect(spy).toHaveBeenCalled(), LONG)
  return spy.mock.calls[0][0].newEvent
}
