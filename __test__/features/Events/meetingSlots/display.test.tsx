import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  useMeetingSlotHarness,
  FIRST,
  KARIM,
  LONG,
  NADIA,
  PAUL,
  answer,
  ctx,
  harnessCalls,
  idOf,
  lastBody,
  openFinder,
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
    ctx.respond = (body, nth) =>
      nth === 0 ? answer(body) : answer(body, { period: WEEK_2 })
    const user = await openFinder([NADIA])
    await ask(user, 'la semaine suivante')

    await waitFor(() => expect(weekSelect()).toHaveValue('1'), LONG)
  })

  it('sends that period with the next request, a new duration', async () => {
    ctx.respond = (body, nth) =>
      nth === 0 ? answer(body) : answer(body, { period: WEEK_2 })
    const user = await openFinder([NADIA])
    await ask(user, 'la semaine suivante')
    await user.click(screen.getByRole('button', { name: '1 h 30' }))

    await waitFor(() => expect(harnessCalls()).toHaveLength(3), LONG)
    expect(lastBody().period).toEqual(WEEK_2)
    expect(lastBody().message).toBeNull()
  })

  it('sends that period when a tag is removed', async () => {
    ctx.respond = (body, nth) =>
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
    ctx.respond = (body, nth) =>
      nth === 0 ? answer(body) : answer(body, { period: MON_TO_WED })
    const user = await openFinder([NADIA])
    await ask(user, 'du lundi au mercredi')
    await user.click(screen.getByRole('button', { name: '30 min' }))

    await waitFor(() => expect(harnessCalls()).toHaveLength(3), LONG)
    expect(lastBody().period).toEqual(MON_TO_WED)
  })

  it('shows a period narrower than a week as a removable tag that restores the whole week', async () => {
    ctx.respond = (body, nth) =>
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
    ctx.respond = (body, nth) =>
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

describe('Trouver un créneau: why a slot is proposed', () => {
  const crowd = [NADIA, PAUL, KARIM]
  const withSlot = (pick: (body: Json) => Json) => {
    ctx.respond = body =>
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
    ctx.respond = (body, nth) =>
      nth === 0 ? answer(body) : answer(body, { period })
    const user = await openFinder([NADIA])
    await ask(user, 'une période')

    expect(await screen.findByRole('button', { name }, LONG)).toBeVisible()
  })

  describe('with the same weekday excluded in both weeks', () => {
    beforeEach(() => {
      ctx.respond = (body, nth) =>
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
