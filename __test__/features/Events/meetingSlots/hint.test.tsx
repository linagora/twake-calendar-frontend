import fr from '@common/locales/fr.json'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  useMeetingSlotHarness,
  CLAIRE,
  FIRST,
  KARIM,
  LONG,
  NADIA,
  OWN_TITLE,
  PAUL,
  THREE_SLOTS,
  answer,
  ctx,
  harnessCalls,
  idOf,
  jsonResponse,
  lastBody,
  openFinder,
  setup,
  state,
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
      ctx.respond = (body, nth) =>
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
    ctx.respond = body =>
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
    ctx.respond = body =>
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
    ctx.respond = body =>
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
    ctx.respond = (body, nth) =>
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
    ctx.respond = (body, nth) =>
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
    ctx.respond = body => answer(body, { exact: false, slots: [] })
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
    ctx.respond = body =>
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
    ctx.respond = (body, nth) =>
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
      ctx.respond = body => (failing ? failure() : answer(body))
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
    ctx.respond = () => jsonResponse({ error: 'model unavailable' }, 503)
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
    ctx.respond = (body, nth) =>
      nth === 0 ? answer(body) : answer(body, { understood: false })
    const user = await openFinder([NADIA])
    await send(user, 'blabla')
    await screen.findByText(/Je n'ai pas compris/, {}, LONG)

    expect(field()).toHaveValue('blabla')
  })

  it('stays in the field after a failure', async () => {
    ctx.respond = (body, nth) =>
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
    ctx.respond = (body, nth) =>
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
    ctx.respond = (body, nth) =>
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
    ctx.respond = body =>
      body.message
        ? jsonResponse({ error: 'model unavailable' }, 503)
        : answer(body)
    await send(user, 'pas vendredi')
    await screen.findByRole('alert', {}, LONG)
    ctx.respond = body => answer(body)
    await user.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(harnessCalls()).toHaveLength(3), LONG)
    expect(lastBody().message).toBe('pas vendredi')
    await screen.findByRole('button', { name: FIRST }, LONG)
    await user.click(screen.getByRole('button', { name: '30 min' }))

    await waitFor(() => expect(harnessCalls()).toHaveLength(4), LONG)
    expect(lastBody().message).toBeNull()
  })
})

describe('Trouver un créneau: a sentence that failed and was changed (R2)', () => {
  const field = (): HTMLElement =>
    screen.getByRole('textbox', { name: 'Préciser la demande' })

  async function failOn(
    user: ReturnType<typeof userEvent.setup>
  ): Promise<void> {
    await screen.findByRole('button', { name: FIRST }, LONG)
    ctx.respond = body =>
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
    ctx.respond = body =>
      body.message ? new Promise<Response>(() => {}) : answer(body)
    await type(user, 'pas vendredi')
    await user.click(screen.getByRole('button', { name: '30 min' }))

    await waitFor(() => expect(harnessCalls()).toHaveLength(3), LONG)
    expect(lastBody().message).toBe('pas vendredi')
    expect(lastBody().rules.durationMinutes).toBe(30)
  })

  it('leaves again with the retry when the search failed', async () => {
    const user = await openFinder([NADIA])
    ctx.respond = body =>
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
