import fr from '@common/locales/fr.json'
import { DateSelectInfo } from '@fullcalendar/react'
import { screen } from '@testing-library/react'
import {
  useMeetingSlotHarness,
  useSlot,
  FIRST,
  LONG,
  NADIA,
  PAUL,
  ctx,
  finderButton,
  harnessCalls,
  lastBody,
  openFinder,
  renderModal,
  setup,
  slot,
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
    await useSlot(user, /Vendredi 8 janvier.*10:00 à 11:00/)

    const saved = await save()
    expect(saved.allday).toBe(false)
    expect(saved.timezone).toBe('Europe/Paris')
    expect(Date.parse(saved.start)).toBe(
      Date.parse('2027-01-08T10:00:00+01:00')
    )
    expect(Date.parse(saved.end)).toBe(Date.parse('2027-01-08T11:00:00+01:00'))
  })
})

describe('Trouver un créneau: in the form of the intent', () => {
  it('opens the search and applies a slot in the embedded form', async () => {
    ctx.extra = { embedded: true }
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
