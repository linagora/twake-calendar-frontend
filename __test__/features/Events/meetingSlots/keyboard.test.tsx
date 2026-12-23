import fr from '@common/locales/fr.json'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  useMeetingSlotHarness,
  FIRST,
  LONG,
  NADIA,
  OWN_TITLE,
  PAUL,
  answer,
  ctx,
  finderButton,
  harnessCalls,
  idOf,
  lastBody,
  onClose,
  openFinder,
  setup,
  slot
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
    ctx.extra = embedded ? { embedded: true } : {}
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
    ctx.respond = (body, nth) =>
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
