import fr from '@common/locales/fr.json'
import { screen, waitFor, within } from '@testing-library/react'
import {
  useMeetingSlotHarness,
  CLAIRE,
  FIRST,
  KARIM,
  LONG,
  NADIA,
  PAUL,
  answer,
  ctx,
  harnessCalls,
  idOf,
  jsonResponse,
  lastBody,
  openFinder,
  setup,
  slot,
  type Json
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

describe('Trouver un créneau: too many requests', () => {
  it('says so with its own message, and retries', async () => {
    let limited = true
    ctx.respond = body =>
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
    ctx.respond = () => jsonResponse({ error: 'model unavailable' }, 503)
    await openFinder([NADIA])

    expect(await screen.findByRole('alert', {}, LONG)).toHaveTextContent(
      "La recherche n'a pas abouti."
    )
  })
})

describe('Trouver un créneau: nobody readable is not free (C1, in the form)', () => {
  it('marks a participant whose calendars cannot be listed as unknown, not free', async () => {
    await setup([KARIM])

    expect(
      await screen.findByRole('img', { name: fr.event.freeBusy.unknown }, LONG)
    ).toBeVisible()
    expect(screen.queryByText('Tout le monde est libre.')).toBeNull()
  })

  it('does not say everybody is free when the read of the calendar fails', async () => {
    ctx.reportStatus = 403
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

describe('Trouver un créneau: a slot with a calendar not visible (C5)', () => {
  it('says to confirm on the line of the slot, and claims no margin for all', async () => {
    ctx.respond = body =>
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
    ctx.respond = body =>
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
    ctx.respond = body =>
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

describe('Trouver un créneau: leaving cancels the search in flight (C10)', () => {
  const pending = (): void => {
    ctx.respond = () => new Promise<Response>(() => {})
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
    ctx.respond = () => jsonResponse({ error: 'model unavailable' }, 503)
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
