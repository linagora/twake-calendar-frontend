import type { Mock } from 'vitest'
import * as eventThunks from '@common/features/Calendars/CalendarSlice'
import EventPopover from '@common/features/Events/EventModal'
import EventUpdateModal from '@common/features/Events/EventUpdateModal'
import { userAttendee } from '@common/features/User/models/attendee'
import { userOrganiser } from '@common/features/User/userDataTypes'
import fr from '@common/locales/fr.json'
import { configureAuth, setTokenSet } from '@linagora/twake-oidc'
import { DateSelectInfo } from '@fullcalendar/react'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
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
  signal: AbortSignal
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
  // the calendars of the answer of the free/busy route, as they are
  raw?: unknown[]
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
let reportStatus = 200
let extraPeople: Person[] = []
let extra: Record<string, unknown> = {}
let stateOver: unknown = null
let setRange: (range: any) => void = vi.fn()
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
  const entity = url.pathname.match(/^\/api\/entity\/([^/]+)$/)
  if (method === 'GET' && entity) {
    const found = [SELF, ...directory].find(p => p.id === entity[1])
    if (!found) return jsonResponse({}, 404)
    const [firstname, ...rest] = found.name.split(' ')
    return jsonResponse({
      user: {
        id: found.id,
        firstname,
        lastname: rest.join(' '),
        preferredEmail: found.email,
        emails: [found.email]
      }
    })
  }
  if (method === 'PUT' && url.pathname.startsWith('/dav/calendars/')) {
    return jsonResponse({}, 201)
  }
  if (method === 'GET' && url.pathname === '/api/users') {
    const found = directory.find(
      p => p.email === url.searchParams.get('email')?.replace(/^mailto:/i, '')
    )
    return jsonResponse(found?.id ? [{ _id: found.id }] : [])
  }
  const home = url.pathname.match(/^\/dav\/calendars\/([^/]+)\.json$/)
  if (method === 'GET' && home) {
    const owner = [SELF, ...directory].find(p => p.id === home[1])
    return jsonResponse({
      _embedded: {
        'dav:calendar': owner?.hidden
          ? []
          : [{ _links: { self: { href: `/calendars/${home[1]}/${home[1]}` } } }]
      }
    })
  }
  if (method === 'REPORT' && url.pathname.startsWith('/dav/calendars/')) {
    const id = url.pathname.split('/')[3]
    const person = [SELF, ...directory].find(p => p.id === id)
    if (reportStatus !== 200) return jsonResponse({}, reportStatus)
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
            calendars: p.raw
              ? p.raw
              : p.hidden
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
        json,
        signal: request.signal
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
        setSelectedRange={setRange}
        calendarRef={{ current: { select: vi.fn() } } as any}
        {...extra}
      />
    </I18n>,
    (stateOver ?? state) as any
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
  await user.click((await screen.findAllByText(person.name, {}, LONG))[0])
  await screen.findAllByText(person.name, {}, LONG)
}

const finderButton = (): HTMLElement =>
  screen.getByRole('button', { name: 'Trouver un créneau' })

async function setup(
  people: Person[] = [NADIA],
  range: DateSelectInfo = defaultRange
): Promise<ReturnType<typeof userEvent.setup>> {
  directory = [...people, ...extraPeople, NADIA, KARIM, PAUL, CLAIRE].filter(
    (p, i, all) => all.findIndex(q => q.email === p.email) === i
  )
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
  extraPeople = []
  reportStatus = 200
  extra = {}
  stateOver = null
  setRange = vi.fn()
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
  vi.restoreAllMocks()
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
      (await screen.findAllByText(/à confirmer avec .*Karim/, {}, LONG)).length
    ).toBeGreaterThan(0)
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

describe('Trouver un créneau: the tags of a period and of excluded days', () => {
  async function ask(
    user: ReturnType<typeof userEvent.setup>,
    text: string
  ): Promise<void> {
    await screen.findByRole('button', { name: /Jeudi 7 janvier/ }, LONG)
    await user.type(
      screen.getByRole('textbox', { name: 'Préciser la demande' }),
      `${text}{Enter}`
    )
    await waitFor(() => expect(harnessCalls()).toHaveLength(2), LONG)
  }

  it.each([
    [
      'several days',
      { start: '2027-01-04', end: '2027-01-06' },
      'Retirer : Du lundi 4 au mercredi 6 janvier'
    ],
    [
      'a single day',
      { start: '2027-01-05', end: '2027-01-05' },
      'Retirer : Le mardi 5 janvier'
    ]
  ])('reads the period of %s in full', async (_label, period, name) => {
    respond = (body, nth) =>
      nth === 0 ? answer(body) : answer(body, { period })
    const user = await openFinder([NADIA])
    await ask(user, 'une période')

    expect(await screen.findByRole('button', { name }, LONG)).toBeVisible()
  })

  describe('with the same weekday excluded in both weeks', () => {
    beforeEach(() => {
      respond = (body, nth) =>
        nth === 0
          ? answer(body)
          : answer(body, {
              rules: {
                ...body.rules,
                excludedDays: body.message
                  ? ['2027-01-06', '2027-01-08', '2027-01-13', '2027-01-15']
                  : body.rules.excludedDays
              }
            })
    })

    it('shows one tag per weekday', async () => {
      const user = await openFinder([NADIA])
      await ask(user, 'pas mercredi, pas vendredi')

      expect(
        await screen.findAllByRole(
          'button',
          { name: 'Retirer : Pas vendredi' },
          LONG
        )
      ).toHaveLength(1)
      expect(
        screen.getAllByRole('button', { name: 'Retirer : Pas mercredi' })
      ).toHaveLength(1)
    })

    it('removes every day of that weekday, and only those', async () => {
      const user = await openFinder([NADIA])
      await ask(user, 'pas mercredi, pas vendredi')
      await user.click(
        await screen.findByRole(
          'button',
          { name: 'Retirer : Pas vendredi' },
          LONG
        )
      )

      await waitFor(() => expect(harnessCalls()).toHaveLength(3), LONG)
      expect([...lastBody().rules.excludedDays].sort()).toEqual([
        '2027-01-06',
        '2027-01-13'
      ])
      expect(lastBody().message).toBeNull()
      await waitFor(() =>
        expect(
          screen.queryByRole('button', { name: 'Retirer : Pas vendredi' })
        ).toBeNull()
      )
      expect(
        screen.getByRole('button', { name: 'Retirer : Pas mercredi' })
      ).toBeVisible()
    })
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

describe('Trouver un créneau: focus and Escape (A1)', () => {
  const where: Array<[string, boolean]> = [
    ['the dialog', false],
    ['the embedded form', true]
  ]

  async function openWithDirtyForm(
    embedded: boolean
  ): Promise<ReturnType<typeof userEvent.setup>> {
    extra = embedded ? { embedded: true } : {}
    const user = await setup([NADIA])
    await user.type(screen.getByLabelText(fr.event.form.title), OWN_TITLE)
    await user.click(finderButton())
    await screen.findByRole('heading', { name: 'Trouver un créneau' }, LONG)
    await screen.findByRole('button', { name: FIRST }, LONG)
    return user
  }

  it.each(where)(
    'moves the focus to the header on open, in %s',
    async (_w, embedded) => {
      await openWithDirtyForm(embedded)

      const back = screen.getByRole('button', { name: 'Revenir au formulaire' })
      const title = screen.getByRole('heading', { name: 'Trouver un créneau' })
      await waitFor(() =>
        expect([back, title]).toContain(document.activeElement)
      )
    }
  )

  describe.each(where)('Escape in %s', (_w, embedded) => {
    const focusOn: Array<[string, () => HTMLElement]> = [
      [
        'the back arrow',
        () => screen.getByRole('button', { name: 'Revenir au formulaire' })
      ],
      ['the body (a slot)', () => screen.getByRole('button', { name: FIRST })],
      [
        'the body (the sentence)',
        () => screen.getByRole('textbox', { name: 'Préciser la demande' })
      ],
      [
        'a footer button',
        () => screen.getByRole('button', { name: 'Utiliser ce créneau' })
      ]
    ]

    it.each(focusOn)(
      'returns to the form from %s, with no question',
      async (_name, target) => {
        const user = await openWithDirtyForm(embedded)
        target().focus()
        await user.keyboard('{Escape}')

        const button = await screen.findByRole(
          'button',
          { name: 'Trouver un créneau' },
          LONG
        )
        expect(button).toBeVisible()
        expect(
          screen.queryByText(fr.editModeDialog.discardChanges.title)
        ).toBeNull()
        expect(onClose).not.toHaveBeenCalled()
        expect(screen.getByLabelText(fr.event.form.title)).toHaveValue(
          OWN_TITLE
        )
      }
    )
  })
})

describe('Trouver un créneau: a tag is one control (A2)', () => {
  beforeEach(() => {
    respond = (body, nth) =>
      nth === 0
        ? answer(body)
        : answer(body, {
            rules: {
              ...body.rules,
              dayPart: 'morning',
              excludedDays: ['2027-01-08'],
              optional: [idOf(body, /Paul/)]
            }
          })
  })

  async function withTags(): Promise<ReturnType<typeof userEvent.setup>> {
    const user = await openFinder([NADIA, PAUL])
    await screen.findByRole('button', { name: FIRST }, LONG)
    await user.type(
      screen.getByRole('textbox', { name: 'Préciser la demande' }),
      'le matin, pas vendredi, Paul facultatif{Enter}'
    )
    await screen.findByRole('button', { name: 'Retirer : Le matin' }, LONG)
    return user
  }

  it('has one named button per tag, with nothing focusable inside', async () => {
    await withTags()
    const tags = screen.getAllByRole('button', { name: /^Retirer : / })

    expect(tags).toHaveLength(3)
    for (const tag of tags) {
      expect(
        tag.querySelector(
          'button, a[href], input, select, textarea, [role="button"], [tabindex]:not([tabindex="-1"])'
        )
      ).toBeNull()
      expect(tag.parentElement?.closest('button, [role="button"]')).toBeNull()
    }
  })

  it('has no button without a name in the dialog', async () => {
    await withTags()

    expect(screen.queryAllByRole('button', { name: '' })).toEqual([])
  })

  it('takes one stop of Tab per tag', async () => {
    const user = await withTags()
    const tags = screen.getAllByRole('button', { name: /^Retirer : / })
    tags[0].focus()
    const visited: Element[] = [document.activeElement as Element]
    for (let i = 1; i < tags.length; i++) {
      await user.tab()
      visited.push(document.activeElement as Element)
    }

    expect(visited).toEqual(tags)
  })

  it('removes the rule with the keyboard', async () => {
    const user = await withTags()
    const count = harnessCalls().length
    screen.getByRole('button', { name: 'Retirer : Le matin' }).focus()
    await user.keyboard('{Enter}')

    await waitFor(() => expect(harnessCalls()).toHaveLength(count + 1), LONG)
    expect(lastBody().rules.dayPart).toBeNull()
  })
})

describe('Trouver un créneau: the typed sentence stays until understood (A7)', () => {
  const field = (): HTMLElement =>
    screen.getByRole('textbox', { name: 'Préciser la demande' })

  async function send(
    user: ReturnType<typeof userEvent.setup>,
    text: string
  ): Promise<void> {
    await screen.findByRole('button', { name: FIRST }, LONG)
    await user.type(field(), `${text}{Enter}`)
    await waitFor(() => expect(harnessCalls()).toHaveLength(2), LONG)
  }

  it('stays in the field when the harness did not understand it', async () => {
    respond = (body, nth) =>
      nth === 0 ? answer(body) : answer(body, { understood: false })
    const user = await openFinder([NADIA])
    await send(user, 'blabla')
    await screen.findByText(/Je n'ai pas compris/, {}, LONG)

    expect(field()).toHaveValue('blabla')
  })

  it('stays in the field after a failure', async () => {
    respond = (body, nth) =>
      nth === 0
        ? answer(body)
        : jsonResponse({ error: 'model unavailable' }, 503)
    const user = await openFinder([NADIA])
    await send(user, 'pas vendredi')
    await screen.findByRole('alert', {}, LONG)

    expect(field()).toHaveValue('pas vendredi')
  })

  it('is cleared once it is understood', async () => {
    const user = await openFinder([NADIA])
    await send(user, 'pas vendredi')
    await screen.findByRole('button', { name: FIRST }, LONG)

    await waitFor(() => expect(field()).toHaveValue(''))
  })

  it('is cleared when a retry is finally understood', async () => {
    let failing = true
    respond = (body, nth) =>
      nth === 0
        ? answer(body)
        : failing
          ? jsonResponse({ error: 'model unavailable' }, 503)
          : answer(body)
    const user = await openFinder([NADIA])
    await send(user, 'pas vendredi')
    await screen.findByRole('alert', {}, LONG)
    failing = false
    await user.click(screen.getByRole('button', { name: 'Réessayer' }))

    await waitFor(() => expect(field()).toHaveValue(''), LONG)
  })

  it('does not send a sentence that was read again, though it stays in the field', async () => {
    respond = (body, nth) =>
      nth === 0 ? answer(body) : answer(body, { understood: false })
    const user = await openFinder([NADIA])
    await send(user, 'blabla')
    await screen.findByText(/Je n'ai pas compris/, {}, LONG)
    await user.click(screen.getByRole('button', { name: '30 min' }))

    await waitFor(() => expect(harnessCalls()).toHaveLength(3), LONG)
    expect(lastBody().message).toBeNull()
    expect(field()).toHaveValue('blabla')
  })

  it('sends a sentence not read yet once, whatever the field holds', async () => {
    const user = await openFinder([NADIA])
    respond = body =>
      body.message
        ? jsonResponse({ error: 'model unavailable' }, 503)
        : answer(body)
    await send(user, 'pas vendredi')
    await screen.findByRole('alert', {}, LONG)
    respond = body => answer(body)
    await user.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(harnessCalls()).toHaveLength(3), LONG)
    expect(lastBody().message).toBe('pas vendredi')
    await screen.findByRole('button', { name: FIRST }, LONG)
    await user.click(screen.getByRole('button', { name: '30 min' }))

    await waitFor(() => expect(harnessCalls()).toHaveLength(4), LONG)
    expect(lastBody().message).toBeNull()
  })
})

describe('Trouver un créneau: a weekly all-day series moved to another day (R1)', () => {
  it('saves the event on the day of the slot, and repeats the series on that weekday', async () => {
    extra = {
      event: {
        uid: 'evt-1',
        calId: CAL_ID,
        title: 'Rituel',
        start: '2027-01-04T00:00:00Z',
        end: '2027-01-05T00:00:00Z',
        timezone: 'Europe/Paris',
        allday: true,
        repetition: { freq: 'weekly', interval: 1, byday: ['MO'] },
        attendee: [
          {
            cn: 'Paul Lemaire',
            cal_address: 'paul@example.com',
            cutype: 'INDIVIDUAL'
          }
        ]
      }
    }
    directory = [NADIA, PAUL]
    const user = renderModal(null as any)
    await openFinderIn(user)
    await user.click(
      await screen.findByRole(
        'button',
        { name: /Jeudi 7 janvier.*14:00 à 15:00/ },
        LONG
      )
    )
    await user.click(
      screen.getByRole('button', { name: 'Utiliser ce créneau' })
    )
    await screen.findByRole('button', { name: 'Changer de créneau' }, LONG)

    const saved = await save()

    expect(saved.allday).toBe(false)
    expect(Date.parse(saved.start)).toBe(
      Date.parse('2027-01-07T14:00:00+01:00')
    )
    expect(Date.parse(saved.end)).toBe(Date.parse('2027-01-07T15:00:00+01:00'))
    expect(saved.repetition.freq).toBe('weekly')
    expect(saved.repetition.byday).toEqual(['TH'])
  })
})

describe('Trouver un créneau: a sentence that failed and was changed (R2)', () => {
  const field = (): HTMLElement =>
    screen.getByRole('textbox', { name: 'Préciser la demande' })

  async function failOn(
    user: ReturnType<typeof userEvent.setup>
  ): Promise<void> {
    await screen.findByRole('button', { name: FIRST }, LONG)
    respond = body =>
      body.message
        ? jsonResponse({ error: 'model unavailable' }, 503)
        : answer(body)
    await user.type(field(), 'pas vendredi{Enter}')
    await screen.findByRole('alert', {}, LONG)
  }

  it('is not sent again once the user emptied the field', async () => {
    const user = await openFinder([NADIA])
    await failOn(user)
    await user.clear(field())
    await user.click(screen.getByRole('button', { name: '30 min' }))

    await waitFor(() => expect(harnessCalls()).toHaveLength(3), LONG)
    expect(lastBody().message).toBeNull()
    expect(lastBody().rules.durationMinutes).toBe(30)
  })

  it('is sent again when it is still, as it was, in the field', async () => {
    const user = await openFinder([NADIA])
    await failOn(user)
    await user.click(screen.getByRole('button', { name: '30 min' }))

    await waitFor(() => expect(harnessCalls()).toHaveLength(3), LONG)
    expect(lastBody().message).toBe('pas vendredi')
  })

  it('is not sent again once the user edited it without asking', async () => {
    const user = await openFinder([NADIA])
    await failOn(user)
    await user.type(field(), ' et le matin')
    await user.click(screen.getByRole('button', { name: '30 min' }))

    await waitFor(() => expect(harnessCalls()).toHaveLength(3), LONG)
    expect(lastBody().message).toBeNull()
  })

  it('lets the user search again without the sentence, the model being down', async () => {
    const user = await openFinder([NADIA])
    await failOn(user)
    await user.clear(field())
    await user.click(screen.getByRole('button', { name: 'Réessayer' }))

    await waitFor(() => expect(harnessCalls()).toHaveLength(3), LONG)
    expect(lastBody().message).toBeNull()
    expect(
      await screen.findByRole('button', { name: FIRST }, LONG)
    ).toBeVisible()
  })
})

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
    const put = calls.find(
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
    stateOver = {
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
    stateOver = teamState
    directory = [PAUL]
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

// ---------------------------------------------------------------------------
// Review of the Calendar branch (notes: "Revue Calendar (6fa8b7df)", C1 to C13)
// ---------------------------------------------------------------------------

const CAL_ID = `${SELF_ID}/cal1`
const BOSS: Person = {
  id: 'u-boss',
  name: 'Big Boss',
  email: 'boss@example.com',
  objectType: 'user',
  busy: [
    { start: '20270107T080000Z', end: '20270107T090000Z' },
    { start: '20270112T140000Z', end: '20270112T150000Z' }
  ]
}

const finderFreeBusy = (): Call[] =>
  calls.filter(
    c =>
      c.method === 'POST' &&
      c.url.pathname === '/dav/calendars/freebusy' &&
      Date.parse(c.json?.end) - Date.parse(c.json?.start) > 10 * 86400000
  )

const uidsAsked = (): string[] =>
  finderFreeBusy().flatMap(c => c.json?.uids ?? [])

const usersAsked = (): string[] =>
  finderFreeBusy().flatMap(c => c.json?.users ?? [])

const rangeAt = (startStr: string, endStr: string): DateSelectInfo =>
  ({
    startStr,
    endStr,
    start: new Date(startStr),
    end: new Date(endStr),
    allDay: false,
    resource: undefined
  }) as unknown as DateSelectInfo

function editedEvent(over: Json = {}): Json {
  return {
    uid: 'evt-1',
    title: 'Point',
    calId: CAL_ID,
    start: '2027-01-06T09:00:00Z',
    end: '2027-01-06T10:00:00Z',
    timezone: 'Europe/Paris',
    allday: false,
    organizer: new userOrganiser({ cn: 'test', cal_address: 'test@test.com' }),
    attendee: [
      new userAttendee({ cn: 'test', cal_address: 'mailto:TEST@test.com' }),
      new userAttendee({ cn: 'Paul Lemaire', cal_address: 'paul@example.com' })
    ],
    URL: '/calendars/667037022b752d0026472254/cal1/evt-1.ics',
    ...over
  }
}

function renderEdit(
  event: Json,
  typeOfAction?: 'solo' | 'all',
  calendar: Json = state.calendars.list[CAL_ID]
): ReturnType<typeof userEvent.setup> {
  directory = [NADIA, KARIM, PAUL, CLAIRE]
  const user = userEvent.setup()
  const list = {
    ...state.calendars.list,
    [calendar.id]: {
      ...calendar,
      events: { [event.uid]: event }
    }
  }
  renderWithProviders(
    <I18n
      lang="fr"
      dictRequire={() => fr}
      polyglot={undefined}
      context={undefined}
      overrides={undefined}
    >
      <EventUpdateModal
        open={true}
        onClose={vi.fn()}
        calId={calendar.id}
        eventId={event.uid}
        eventData={event as any}
        typeOfAction={typeOfAction}
      />
    </I18n>,
    {
      ...state,
      calendars: { ...state.calendars, list }
    } as any
  )
  return user
}

async function openFinderIn(
  user: ReturnType<typeof userEvent.setup>
): Promise<void> {
  await user.click(
    await screen.findByRole('button', { name: 'Trouver un créneau' }, LONG)
  )
  await waitFor(() => expect(harnessCalls().length).toBeGreaterThan(0), LONG)
}

describe('Trouver un créneau: nobody readable is not free (C1, in the form)', () => {
  it('marks a participant whose calendars cannot be listed as unknown, not free', async () => {
    await setup([KARIM])

    expect(
      await screen.findByRole('img', { name: fr.event.freeBusy.unknown }, LONG)
    ).toBeVisible()
    expect(screen.queryByText('Tout le monde est libre.')).toBeNull()
  })

  it('does not say everybody is free when the read of the calendar fails', async () => {
    reportStatus = 403
    await setup([NADIA])

    expect(
      await screen.findByRole('img', { name: fr.event.freeBusy.unknown }, LONG)
    ).toBeVisible()
    expect(screen.queryByText('Tout le monde est libre.')).toBeNull()
  })

  it('shows the unknown mark without HARNESS_BASE_URL too', async () => {
    delete (window as any).HARNESS_BASE_URL
    await setup([KARIM])

    expect(
      await screen.findByRole('img', { name: fr.event.freeBusy.unknown }, LONG)
    ).toBeVisible()
  })
})

describe('Trouver un créneau: hidden calendars in the sentence (C13)', () => {
  it('never says free for 0 participant, only that the calendar is not visible', async () => {
    await setup([CLAIRE])

    expect(
      await screen.findByText(/Agenda de .*Claire.* non visible/, {}, LONG)
    ).toBeVisible()
    expect(screen.queryByText(/Libre pour 0/)).toBeNull()
  })

  it('says how many are free when some are readable', async () => {
    await setup([PAUL, CLAIRE])

    expect(
      await screen.findByText(/Libre pour 1 participant\./, {}, LONG)
    ).toBeVisible()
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
    extraPeople = [BOSS]
  })

  async function createIn(
    calendar: Json,
    people: Person[],
    open = true
  ): Promise<ReturnType<typeof userEvent.setup>> {
    stateOver = {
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
    extraPeople = [BOSS]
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
    respond = body =>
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
    respond = body =>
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
    extraPeople = [{ ...BOSS, hidden: true }]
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

describe('Trouver un créneau: the uid of the event in the free/busy request (C3)', () => {
  it('sends no uid when creating', async () => {
    await openFinder([PAUL])

    expect(finderFreeBusy().length).toBeGreaterThan(0)
    expect(uidsAsked()).toEqual([])
  })

  it('sends no uid when duplicating an event', async () => {
    extra = { event: editedEvent() }
    const user = renderModal(null as any)
    directory = [NADIA, PAUL]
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
    stateOver = {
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
    stateOver = {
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
    stateOver = {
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

describe('Trouver un créneau: a slot with a calendar not visible (C5)', () => {
  it('says to confirm on the line of the slot, and claims no margin for all', async () => {
    respond = body =>
      answer(body, {
        slots: [
          slot('2027-01-07T14:00:00+01:00', '2027-01-07T15:00:00+01:00', {
            unknown: [idOf(body, /Karim/)]
          })
        ]
      })
    await openFinder([NADIA, KARIM])

    const button = await screen.findByRole('button', { name: FIRST }, LONG)
    expect(within(button).getByText(/à confirmer avec .*Karim/)).toBeVisible()
    expect(button).not.toHaveTextContent(/marge/)
    expect(button).not.toHaveTextContent(/pour tous/)
  })
})

describe('Trouver un créneau: absent and not visible on the same slot (C5)', () => {
  const slotLine = async (): Promise<HTMLElement> =>
    screen.findByRole('button', { name: FIRST }, LONG)

  it('names the absent and the calendar not visible on the line of the slot', async () => {
    respond = body =>
      answer(body, {
        exact: false,
        slots: [
          slot('2027-01-07T14:00:00+01:00', '2027-01-07T15:00:00+01:00', {
            missing: [idOf(body, /Nadia/)],
            unknown: [idOf(body, /Claire/)]
          })
        ]
      })
    await openFinder([NADIA, CLAIRE])
    const line = await slotLine()

    expect(within(line).getByText(/Pas disponible : .*Nadia/)).toBeVisible()
    expect(within(line).getByText(/à confirmer avec .*Claire/)).toBeVisible()
  })

  it('names the optional absent and the calendar not visible on the line of the slot', async () => {
    respond = body =>
      answer(body, {
        slots: [
          slot('2027-01-07T14:00:00+01:00', '2027-01-07T15:00:00+01:00', {
            optionalMissing: [idOf(body, /Paul/)],
            unknown: [idOf(body, /Claire/)]
          })
        ]
      })
    await openFinder([NADIA, PAUL, CLAIRE])
    const line = await slotLine()

    expect(
      within(line).getByText(/Sans Paul, présence facultative/)
    ).toBeVisible()
    expect(within(line).getByText(/à confirmer avec .*Claire/)).toBeVisible()
  })
})

describe('Trouver un créneau: a sentence not read yet (C6)', () => {
  const type = async (
    user: ReturnType<typeof userEvent.setup>,
    text: string
  ): Promise<void> => {
    await screen.findByRole('button', { name: FIRST }, LONG)
    await user.type(
      screen.getByRole('textbox', { name: 'Préciser la demande' }),
      `${text}{Enter}`
    )
    await waitFor(() => expect(harnessCalls()).toHaveLength(2), LONG)
  }

  it('leaves again with the next request when the search is replaced', async () => {
    const user = await openFinder([NADIA])
    respond = body =>
      body.message ? new Promise<Response>(() => {}) : answer(body)
    await type(user, 'pas vendredi')
    await user.click(screen.getByRole('button', { name: '30 min' }))

    await waitFor(() => expect(harnessCalls()).toHaveLength(3), LONG)
    expect(lastBody().message).toBe('pas vendredi')
    expect(lastBody().rules.durationMinutes).toBe(30)
  })

  it('leaves again with the retry when the search failed', async () => {
    const user = await openFinder([NADIA])
    respond = body =>
      body.message
        ? jsonResponse({ error: 'model unavailable' }, 503)
        : answer(body)
    await type(user, 'pas vendredi')
    await screen.findByRole('alert', {}, LONG)
    await user.click(screen.getByRole('button', { name: 'Réessayer' }))

    await waitFor(() => expect(harnessCalls()).toHaveLength(3), LONG)
    expect(lastBody().message).toBe('pas vendredi')
  })

  it('is sent once only, once it was read', async () => {
    const user = await openFinder([NADIA])
    await type(user, 'pas vendredi')
    await screen.findByRole('button', { name: FIRST }, LONG)
    await user.click(screen.getByRole('button', { name: '30 min' }))

    await waitFor(() => expect(harnessCalls()).toHaveLength(3), LONG)
    expect(lastBody().message).toBeNull()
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
    stateOver = {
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
    stateOver = {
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

describe('Trouver un créneau: an all-day event applied to the grid (C9)', () => {
  it('leaves all-day in the preview of the grid, at the hours of the slot', async () => {
    let range: any = {
      ...defaultRange,
      startStr: '2027-01-06',
      endStr: '2027-01-07',
      allDay: true
    }
    const initial = range
    setRange = (next: any) => {
      range = typeof next === 'function' ? next(range) : next
    }
    const user = await openFinder([NADIA], initial)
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

    await waitFor(() => expect(range.allDay).toBe(false))
    expect(new Date(range.start).getTime()).toBe(
      Date.parse('2027-01-08T10:00:00+01:00')
    )
    expect(new Date(range.end).getTime()).toBe(
      Date.parse('2027-01-08T11:00:00+01:00')
    )
  })
})

describe('Trouver un créneau: leaving cancels the search in flight (C10)', () => {
  const pending = (): void => {
    respond = () => new Promise<Response>(() => {})
  }

  it.each([
    [
      'Annuler',
      (u: any) => u.click(screen.getByRole('button', { name: 'Annuler' }))
    ],
    [
      'the back arrow',
      (u: any) =>
        u.click(screen.getByRole('button', { name: 'Revenir au formulaire' }))
    ],
    ['Escape', (u: any) => u.keyboard('{Escape}')]
  ])('aborts the opening search when leaving with %s', async (_name, leave) => {
    pending()
    const user = await openFinder([NADIA])
    await leave(user)

    await waitFor(() =>
      expect(harnessCalls().at(-1)!.signal.aborted).toBe(true)
    )
  })

  it('aborts the search of a new duration', async () => {
    const user = await openFinder([NADIA])
    await screen.findByRole('button', { name: FIRST }, LONG)
    pending()
    await user.click(screen.getByRole('button', { name: '30 min' }))
    await waitFor(() => expect(harnessCalls()).toHaveLength(2), LONG)
    await user.click(screen.getByRole('button', { name: 'Annuler' }))

    await waitFor(() =>
      expect(harnessCalls().at(-1)!.signal.aborted).toBe(true)
    )
  })

  it('aborts the search of a sentence', async () => {
    const user = await openFinder([NADIA])
    await screen.findByRole('button', { name: FIRST }, LONG)
    pending()
    await user.type(
      screen.getByRole('textbox', { name: 'Préciser la demande' }),
      'pas vendredi{Enter}'
    )
    await waitFor(() => expect(harnessCalls()).toHaveLength(2), LONG)
    await user.click(screen.getByRole('button', { name: 'Annuler' }))

    await waitFor(() =>
      expect(harnessCalls().at(-1)!.signal.aborted).toBe(true)
    )
  })

  it('aborts a retry', async () => {
    respond = () => jsonResponse({ error: 'model unavailable' }, 503)
    const user = await openFinder([NADIA])
    await screen.findByRole('alert', {}, LONG)
    pending()
    await user.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(harnessCalls()).toHaveLength(2), LONG)
    await user.click(screen.getByRole('button', { name: 'Annuler' }))

    await waitFor(() =>
      expect(harnessCalls().at(-1)!.signal.aborted).toBe(true)
    )
  })
})

describe('Trouver un créneau: a busy list that is not a list (C11)', () => {
  it.each([
    ['absent', [{ id: 'events' }]],
    ['a string', [{ id: 'events', busy: 'oops' }]],
    ['an object', [{ id: 'events', busy: { start: 'x' } }]],
    ['null', [{ id: 'events', busy: null }]]
  ])('treats a calendar whose busy is %s as unreadable', async (_what, raw) => {
    await openFinder([{ ...NADIA, raw }])

    expect(lastBody().people.find((p: Json) => !p.self).busy).toBeNull()
  })

  it('still reads the person whose busy is a list', async () => {
    await openFinder([NADIA])

    expect(lastBody().people.find((p: Json) => !p.self).busy).not.toBeNull()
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

describe('Trouver un créneau: in the form of the intent', () => {
  it('opens the search and applies a slot in the embedded form', async () => {
    extra = { embedded: true }
    const user = await openFinder([NADIA])
    await user.click(await screen.findByRole('button', { name: FIRST }, LONG))
    await user.click(
      screen.getByRole('button', { name: 'Utiliser ce créneau' })
    )

    expect(
      await screen.findByRole('button', { name: 'Changer de créneau' }, LONG)
    ).toBeVisible()
    expect(screen.getByText('Nadia Ferrand')).toBeInTheDocument()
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
