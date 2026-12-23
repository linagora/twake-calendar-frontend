import fr from '@common/locales/fr.json'
import { screen, waitFor } from '@testing-library/react'
import {
  useMeetingSlotHarness,
  CAL_ID,
  LONG,
  NADIA,
  OWN_DESCRIPTION,
  OWN_TITLE,
  PAUL,
  ctx,
  finderButton,
  onClose,
  openFinder,
  openFinderIn,
  renderModal,
  setup,
  slot,
  slotButton,
  type Json,
  save,
  pickSlot,
  useSlot,
  defaultRange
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
    await pickSlot(user, /Vendredi 8 janvier.*10:00 à 11:00/)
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

describe('Trouver un créneau: a weekly all-day series moved to another day (R1)', () => {
  it('saves the event on the day of the slot, and repeats the series on that weekday', async () => {
    ctx.extra = {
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
    ctx.directory = [NADIA, PAUL]
    const user = renderModal(null as any)
    await openFinderIn(user)
    await useSlot(user, /Jeudi 7 janvier.*14:00 à 15:00/)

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

describe('Trouver un créneau: an all-day event applied to the grid (C9)', () => {
  it('leaves all-day in the preview of the grid, at the hours of the slot', async () => {
    let range: any = {
      ...defaultRange,
      startStr: '2027-01-06',
      endStr: '2027-01-07',
      allDay: true
    }
    const initial = range
    ctx.setRange = (next: any) => {
      range = typeof next === 'function' ? next(range) : next
    }
    const user = await openFinder([NADIA], initial)
    await useSlot(user, /Vendredi 8 janvier.*10:00 à 11:00/)

    await waitFor(() => expect(range.allDay).toBe(false))
    expect(new Date(range.start).getTime()).toBe(
      Date.parse('2027-01-08T10:00:00+01:00')
    )
    expect(new Date(range.end).getTime()).toBe(
      Date.parse('2027-01-08T11:00:00+01:00')
    )
  })
})
