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
import { renderWithProviders } from '../../../utils/Renderwithproviders'

export const CALENDAR = 'https://calendar.example.com'
export const HARNESS = 'https://harness.example.com'
export const ELSEWHERE = 'https://elsewhere.example.com'

/*
 * Need: docs of 2026-12-21 "Trouver un créneau" (Contrat, Calendar) and the
 * approved design Dialogue.dc.html (French copy). The only fake is the
 * network: the Calendar API, the harness at HARNESS_BASE_URL, and any other
 * origin. The form is driven through EventModal, by role and accessible name.
 *
 * The event is on Wednesday 2027-01-06, 10:00 to 11:00 in Europe/Paris, so the
 * window is the two weeks from Monday 2027-01-04 to Sunday 2027-01-17.
 */

export type Json = Record<string, any>
export type Call = {
  method: string
  url: URL
  headers: Headers
  text: string
  json: Json | null
  signal: AbortSignal
}

export type Person = {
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

export const SELF_ID = '667037022b752d0026472254'
export const SELF: Person = {
  id: SELF_ID,
  name: 'test',
  email: 'test@test.com',
  objectType: 'user',
  busy: [
    { start: '20270107T120000Z', end: '20270107T130000Z' },
    { start: '20270111T090000Z', end: '20270111T100000Z' }
  ]
}
export const NADIA: Person = {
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
export const KARIM: Person = {
  id: 'u-karim',
  name: 'Karim Belaid',
  email: 'karim@example.com',
  objectType: 'user',
  hidden: true
}
export const PAUL: Person = {
  id: 'u-paul',
  name: 'Paul Lemaire',
  email: 'paul@example.com',
  objectType: 'user',
  busy: []
}
export const CLAIRE: Person = {
  name: 'Claire Dubois',
  email: 'claire@external.example.org',
  objectType: 'contact'
}

export const SECRET_TITLE = 'Rendez-vous médecin de Nadia'
export const SECRET_UID = 'uid-secret-8c1f'
export const OWN_TITLE = 'Point lancement'
export const OWN_DESCRIPTION = 'Ordre du jour confidentiel'

export const toMs = (compact: string): number =>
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

export type Respond = (body: Json, nth: number) => Response | Promise<Response>

export const jsonResponse = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' }
  })

export const idOf = (body: Json, name: RegExp): string =>
  body.people.find((p: Json) => name.test(p.name)).id

export const slot = (
  start: string,
  end: string,
  over: Partial<
    Record<'missing' | 'optionalMissing' | 'unknown' | 'chained', string[]>
  > = {}
): Json => ({
  start,
  end,
  missing: [],
  optionalMissing: [],
  unknown: [],
  chained: [],
  ...over
})

export const THREE_SLOTS = [
  slot('2027-01-07T14:00:00+01:00', '2027-01-07T15:00:00+01:00'),
  slot('2027-01-08T10:00:00+01:00', '2027-01-08T11:00:00+01:00'),
  slot('2027-01-06T14:30:00+01:00', '2027-01-06T15:30:00+01:00')
]

export const answer = (body: Json, over: Json = {}): Response =>
  jsonResponse({
    understood: true,
    period: body.period,
    rules: body.rules,
    exact: true,
    slots: THREE_SLOTS,
    ...over
  })

export const harnessCalls = (): Call[] =>
  ctx.calls.filter(
    c => c.method === 'POST' && c.url.href === `${HARNESS}/v1/meeting-slots`
  )
export const harnessBodies = (): Json[] =>
  harnessCalls().map(c => c.json as Json)
export const lastBody = (): Json => harnessBodies().at(-1) as Json

async function route(call: Call): Promise<Response> {
  const { url, method } = call
  if (url.origin === HARNESS && url.pathname === '/v1/meeting-slots') {
    return ctx.respond(call.json as Json, harnessCalls().length - 1)
  }
  if (url.origin !== CALENDAR) {
    return ctx.otherOrigin ? ctx.otherOrigin(call) : jsonResponse({}, 404)
  }
  if (method === 'POST' && url.pathname === '/api/people/search') {
    const q = String(call.json?.q ?? '').toLowerCase()
    return jsonResponse(
      ctx.directory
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
    const found = [SELF, ...ctx.directory].find(p => p.id === entity[1])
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
    const found = ctx.directory.find(
      p => p.email === url.searchParams.get('email')?.replace(/^mailto:/i, '')
    )
    return jsonResponse(found?.id ? [{ _id: found.id }] : [])
  }
  const home = url.pathname.match(/^\/dav\/calendars\/([^/]+)\.json$/)
  if (method === 'GET' && home) {
    const owner = [SELF, ...ctx.directory].find(p => p.id === home[1])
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
    const person = [SELF, ...ctx.directory].find(p => p.id === id)
    if (ctx.reportStatus !== 200) return jsonResponse({}, ctx.reportStatus)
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
        const p = [SELF, ...ctx.directory].find(x => x.id === id)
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
      ctx.calls.push(call)
      return route(call)
    })
  )
}

export const defaultRange = {
  startStr: '2027-01-06T10:00',
  endStr: '2027-01-06T11:00',
  start: new Date('2027-01-06T10:00'),
  end: new Date('2027-01-06T11:00'),
  allDay: false,
  resource: undefined
} as unknown as DateSelectInfo

export const state = {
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

export const onClose = vi.fn()

export function renderModal(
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
        setSelectedRange={ctx.setRange}
        calendarRef={{ current: { select: vi.fn() } } as any}
        {...ctx.extra}
      />
    </I18n>,
    (ctx.stateOver ?? state) as any
  )
  return user
}

export const LONG = { timeout: 5000 }

export async function addParticipant(
  user: ReturnType<typeof userEvent.setup>,
  person: Person
): Promise<void> {
  const input = screen.getByLabelText(fr.peopleSearch.label)
  await user.click(input)
  await user.type(input, person.name.split(' ')[0])
  await user.click((await screen.findAllByText(person.name, {}, LONG))[0])
  await screen.findAllByText(person.name, {}, LONG)
}

export const finderButton = (): HTMLElement =>
  screen.getByRole('button', { name: 'Trouver un créneau' })

export async function setup(
  people: Person[] = [NADIA],
  range: DateSelectInfo = defaultRange
): Promise<ReturnType<typeof userEvent.setup>> {
  ctx.directory = [
    ...people,
    ...ctx.extraPeople,
    NADIA,
    KARIM,
    PAUL,
    CLAIRE
  ].filter((p, i, all) => all.findIndex(q => q.email === p.email) === i)
  const user = renderModal(range)
  for (const p of people) await addParticipant(user, p)
  return user
}

export async function openFinder(
  people: Person[] = [NADIA],
  range: DateSelectInfo = defaultRange
): Promise<ReturnType<typeof userEvent.setup>> {
  const user = await setup(people, range)
  await user.click(finderButton())
  await screen.findByRole('heading', { name: 'Trouver un créneau' }, LONG)
  await waitFor(() => expect(harnessCalls().length).toBeGreaterThan(0), LONG)
  return user
}

export const slotButton = (re: RegExp): HTMLElement =>
  screen.getByRole('button', { name: re })

export const instants = (list: { start: string; end: string }[]): number[][] =>
  list
    .map(b => [Date.parse(b.start), Date.parse(b.end)])
    .sort((a, b) => a[0] - b[0])

export const asInstants = (
  list: { start: string; end: string }[]
): number[][] =>
  list.map(b => [toMs(b.start), toMs(b.end)]).sort((a, b) => a[0] - b[0])

export const ctx = {
  calls: [] as Call[],
  directory: [] as Person[],
  respond: (() => new Response()) as Respond,
  reportStatus: 200,
  extraPeople: [] as Person[],
  extra: {} as Record<string, unknown>,
  stateOver: null as unknown,
  setRange: vi.fn() as (range: any) => void,
  otherOrigin: null as ((call: Call) => Response) | null
}

export const FIRST = /Jeudi 7 janvier/

export const CAL_ID = `${SELF_ID}/cal1`
export const BOSS: Person = {
  id: 'u-boss',
  name: 'Big Boss',
  email: 'boss@example.com',
  objectType: 'user',
  busy: [
    { start: '20270107T080000Z', end: '20270107T090000Z' },
    { start: '20270112T140000Z', end: '20270112T150000Z' }
  ]
}

export const finderFreeBusy = (): Call[] =>
  ctx.calls.filter(
    c =>
      c.method === 'POST' &&
      c.url.pathname === '/dav/calendars/freebusy' &&
      Date.parse(c.json?.end) - Date.parse(c.json?.start) > 10 * 86400000
  )

export const uidsAsked = (): string[] =>
  finderFreeBusy().flatMap(c => c.json?.uids ?? [])

export const usersAsked = (): string[] =>
  finderFreeBusy().flatMap(c => c.json?.users ?? [])

export const rangeAt = (startStr: string, endStr: string): DateSelectInfo =>
  ({
    startStr,
    endStr,
    start: new Date(startStr),
    end: new Date(endStr),
    allDay: false,
    resource: undefined
  }) as unknown as DateSelectInfo

export function editedEvent(over: Json = {}): Json {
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

export function renderEdit(
  event: Json,
  typeOfAction?: 'solo' | 'all',
  calendar: Json = state.calendars.list[CAL_ID]
): ReturnType<typeof userEvent.setup> {
  ctx.directory = [NADIA, KARIM, PAUL, CLAIRE]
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

export async function openFinderIn(
  user: ReturnType<typeof userEvent.setup>
): Promise<void> {
  await user.click(
    await screen.findByRole('button', { name: 'Trouver un créneau' }, LONG)
  )
  await waitFor(() => expect(harnessCalls().length).toBeGreaterThan(0), LONG)
}

export function useMeetingSlotHarness(): void {
  beforeEach(() => {
    sessionStorage.clear()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-21T09:00:00.000Z'))
    ctx.calls = []
    ctx.extraPeople = []
    ctx.reportStatus = 200
    ctx.extra = {}
    ctx.stateOver = null
    ctx.setRange = vi.fn()
    ctx.otherOrigin = null
    ctx.respond = body => answer(body)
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
}

export async function save(): Promise<Json> {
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

export async function pickSlot(
  user: ReturnType<typeof userEvent.setup>,
  name: RegExp
): Promise<void> {
  await user.click(await screen.findByRole('button', { name }, LONG))
}

export async function useSlot(
  user: ReturnType<typeof userEvent.setup>,
  name: RegExp
): Promise<void> {
  await pickSlot(user, name)
  await user.click(screen.getByRole('button', { name: 'Utiliser ce créneau' }))
  await screen.findByRole('button', { name: 'Changer de créneau' }, LONG)
}
