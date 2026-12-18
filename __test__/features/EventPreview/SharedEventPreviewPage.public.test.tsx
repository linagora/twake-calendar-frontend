import { setupStore } from '@common/app/store'
import { VCalComponent } from '@common/features/Calendars/types/CalendarData'
import { api } from '@common/utils/apiUtils'
import { TwakeMuiThemeProvider } from '@linagora/twake-mui'
import { SharedEventPreviewPage } from '@public/features/EventPreview/SharedEventPreviewPage'
import * as SharedEventDao from '@public/features/EventPreview/SharedEventDao'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import '@testing-library/jest-dom'
import ky, { HTTPError } from 'ky'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router'
import { I18nContext } from 'twake-i18n'

function makeEventJson(extraAttendees: string[] = []): VCalComponent {
  return [
    'vcalendar',
    [
      ['prodid', {}, 'text', '-//Linagora//Twake-Calendar//EN'],
      ['version', {}, 'text', '2.0']
    ],
    [
      [
        'vevent',
        [
          ['uid', {}, 'text', 'event-uid-1'],
          ['dtstart', {}, 'date-time', '2026-12-10T10:00:00Z'],
          ['dtend', {}, 'date-time', '2026-12-10T11:00:00Z'],
          ['summary', {}, 'text', 'Onboarding'],
          ['location', {}, 'text', 'Paris'],
          [
            'organizer',
            { cn: 'Jane Doe' },
            'cal-address',
            'mailto:jane@example.com'
          ],
          [
            'attendee',
            {
              cn: 'Jane Doe',
              partstat: 'ACCEPTED',
              role: 'REQ-PARTICIPANT',
              cutype: 'INDIVIDUAL'
            },
            'cal-address',
            'mailto:jane@example.com'
          ],
          ...extraAttendees.map(email => [
            'attendee',
            {
              partstat: 'NEEDS-ACTION',
              role: 'REQ-PARTICIPANT',
              cutype: 'INDIVIDUAL'
            },
            'cal-address',
            `mailto:${email}`
          ])
        ],
        []
      ]
    ]
  ] as unknown as VCalComponent
}

function renderSharedPage(url: string) {
  const store = setupStore()
  const page = (lang: string) => (
    <Provider store={store}>
      <TwakeMuiThemeProvider>
        <I18nContext.Provider
          value={{
            t: (key: string, vars?: Record<string, string>) => {
              if (key === 'locale') return lang
              if (vars) {
                const params = Object.entries(vars)
                  .map(([k, v]) => `${k}=${v}`)
                  .join(',')
                return `${key}(${params})`
              }
              return key
            },
            f: (date: Date) => date.toISOString(),
            lang
          }}
        >
          <MemoryRouter initialEntries={[url]}>
            <SharedEventPreviewPage />
          </MemoryRouter>
        </I18nContext.Provider>
      </TwakeMuiThemeProvider>
    </Provider>
  )
  const view = render(page('en'))
  return {
    changeLanguage: (lang: string) => view.rerender(page(lang))
  }
}

async function submitGuestRegistration(): Promise<void> {
  fireEvent.click(
    await screen.findByRole('button', { name: 'eventPreview.ACCEPTED' })
  )
  fireEvent.change(screen.getByRole('textbox'), {
    target: { value: 'guest@example.com' }
  })
  fireEvent.click(
    screen.getByRole('button', { name: 'booking.confirm.button' })
  )
}

describe('SharedEventPreviewPage', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('shows missing token error when eventToken query param is absent', () => {
    renderSharedPage('/sharedEvents')

    expect(screen.getByText('error.cannotLoadEvent')).toBeInTheDocument()
    expect(screen.getByText('error.missingToken')).toBeInTheDocument()
  })

  it('shows event details without registration form for a VIEW token', async () => {
    vi.spyOn(SharedEventDao, 'fetchSharedEvent').mockResolvedValue({
      eventJSON: makeEventJson()
    })
    vi.spyOn(SharedEventDao, 'fetchEventTokenRight').mockResolvedValue({
      right: 'VIEW'
    })

    renderSharedPage('/sharedEvents?eventToken=tok-view')

    expect(
      await screen.findByRole('heading', { name: 'Onboarding' })
    ).toBeInTheDocument()
    expect(screen.getByText('Jane Doe')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'booking.confirm.button' })
    ).not.toBeInTheDocument()
  })

  it('validates email, registers attendee on ADD_ATTENDEE token, displays success message, and refreshes participants', async () => {
    const fetchEventSpy = vi
      .spyOn(SharedEventDao, 'fetchSharedEvent')
      .mockResolvedValueOnce({ eventJSON: makeEventJson() })
      .mockResolvedValueOnce({
        eventJSON: makeEventJson(['guest@example.com'])
      })
    vi.spyOn(SharedEventDao, 'fetchEventTokenRight').mockResolvedValue({
      right: 'ADD_ATTENDEE'
    })
    const addSpy = vi.spyOn(api, 'post').mockResolvedValue(new Response(null))

    renderSharedPage('/sharedEvents?eventToken=tok-add')

    expect(
      await screen.findByRole('heading', { name: 'Onboarding' })
    ).toBeInTheDocument()
    expect(screen.queryByText('guest@example.com')).not.toBeInTheDocument()

    // Attending Yes/No/Maybe buttons are shown, but email form is hidden until one is clicked
    expect(
      screen.getByText('eventPreview.attendingQuestion')
    ).toBeInTheDocument()
    const yesBtn = screen.getByRole('button', { name: 'eventPreview.ACCEPTED' })
    const noBtn = screen.getByRole('button', { name: 'eventPreview.DECLINED' })
    const maybeBtn = screen.getByRole('button', {
      name: 'eventPreview.TENTATIVE'
    })
    expect(yesBtn).toHaveAttribute('aria-pressed', 'false')
    expect(noBtn).toHaveAttribute('aria-pressed', 'false')
    expect(maybeBtn).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'booking.confirm.button' })
    ).not.toBeInTheDocument()

    // Clicking Maybe reveals the registration form
    fireEvent.click(maybeBtn)
    expect(maybeBtn).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('textbox')).toBeInTheDocument()

    // Switching to Yes keeps the form open
    fireEvent.click(yesBtn)
    expect(yesBtn).toHaveAttribute('aria-pressed', 'true')
    expect(maybeBtn).toHaveAttribute('aria-pressed', 'false')

    // Invalid empty submit
    fireEvent.click(
      screen.getByRole('button', { name: 'booking.confirm.button' })
    )
    expect(
      await screen.findByText('booking.error.emailRequired')
    ).toBeInTheDocument()
    expect(addSpy).not.toHaveBeenCalled()

    // Cancel clears input, resets selection, and hides the registration form
    const emailInput = screen.getByRole('textbox')
    fireEvent.change(emailInput, { target: { value: 'not-an-email' } })
    fireEvent.click(screen.getByRole('button', { name: 'common.cancel' }))
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(yesBtn).toHaveAttribute('aria-pressed', 'false')

    // Select No to open the form again and check invalid email format
    fireEvent.click(noBtn)
    const reopenedInput = screen.getByRole('textbox')
    fireEvent.change(reopenedInput, { target: { value: 'not-an-email' } })
    fireEvent.click(
      screen.getByRole('button', { name: 'booking.confirm.button' })
    )
    expect(
      await screen.findByText('peopleSearch.invalidEmail(email=not-an-email)')
    ).toBeInTheDocument()
    expect(addSpy).not.toHaveBeenCalled()

    // Valid registration
    fireEvent.change(reopenedInput, { target: { value: 'guest@example.com' } })
    fireEvent.click(
      screen.getByRole('button', { name: 'booking.confirm.button' })
    )

    await waitFor(() => {
      expect(addSpy).toHaveBeenCalledWith(
        'api/events/addAttendee?eventToken=tok-add',
        {
          json: {
            mailAddress: 'guest@example.com',
            participationStatus: 'DECLINED'
          }
        }
      )
      expect(fetchEventSpy).toHaveBeenCalledTimes(2)
    })

    expect(
      await screen.findByText('sharedEvent.register.success')
    ).toBeInTheDocument()
    expect(screen.getByText('guest@example.com')).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })

  it.each([
    [
      new Response('The event token reached its limit of 16 added attendees', {
        status: 403
      }),
      'sharedEvent.error.attendeeLimitReached'
    ],
    [
      Response.json({ message: 'Attendee limit reached' }, { status: 403 }),
      'sharedEvent.error.attendeeLimitReached'
    ],
    [
      Response.json({ reason: 'forbidden' }, { status: 403 }),
      'sharedEvent.error.registerFailed'
    ]
  ])(
    'uses the parsed 403 response to show %s',
    async (response, translationKey) => {
      const load = vi
        .spyOn(SharedEventDao, 'fetchSharedEvent')
        .mockResolvedValue({
          eventJSON: makeEventJson()
        })
      vi.spyOn(SharedEventDao, 'fetchEventTokenRight').mockResolvedValue({
        right: 'ADD_ATTENDEE'
      })
      vi.spyOn(SharedEventDao, 'addAttendeeToSharedEvent').mockImplementation(
        async () => {
          await ky.post('http://localhost/api/events/addAttendee', {
            fetch: async () => response
          })
        }
      )

      renderSharedPage('/sharedEvents?eventToken=tok-add')
      await submitGuestRegistration()

      expect(await screen.findByText(translationKey)).toBeInTheDocument()
      expect(response.bodyUsed).toBe(true)
      expect(load).toHaveBeenCalledTimes(1)
    }
  )

  it.each([
    ['api/eventTokens/path-secret%2F123', 'api/eventTokens/...', 'path-secret'],
    [
      'api/events?eventToken=query-secret',
      'api/events?eventToken=...',
      'query-secret'
    ]
  ])(
    'masks token credentials in shared-event load errors',
    async (path, maskedPath, secret) => {
      vi.spyOn(SharedEventDao, 'fetchSharedEvent').mockResolvedValue({
        eventJSON: makeEventJson()
      })
      const httpError = new HTTPError(
        new Response(null, { status: 500 }),
        new Request(`http://localhost/${path}`),
        {} as never
      )
      vi.spyOn(SharedEventDao, 'fetchEventTokenRight').mockRejectedValue(
        httpError
      )

      renderSharedPage('/sharedEvents?eventToken=tok-add')

      expect(
        await screen.findByText(text => text.includes(maskedPath))
      ).toBeInTheDocument()
      expect(
        screen.queryByText(text => text.includes(secret))
      ).not.toBeInTheDocument()
    }
  )

  it('keeps confirmed attendees and warns when refreshing a successful registration fails', async () => {
    vi.spyOn(SharedEventDao, 'fetchSharedEvent')
      .mockResolvedValueOnce({ eventJSON: makeEventJson() })
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce({
        eventJSON: makeEventJson(['guest@example.com'])
      })
    vi.spyOn(SharedEventDao, 'fetchEventTokenRight').mockResolvedValue({
      right: 'ADD_ATTENDEE'
    })
    vi.spyOn(SharedEventDao, 'addAttendeeToSharedEvent').mockResolvedValue()

    renderSharedPage('/sharedEvents?eventToken=tok-add')
    await submitGuestRegistration()

    expect(
      await screen.findByText('sharedEvent.register.success')
    ).toBeInTheDocument()
    expect(
      screen.getByText('sharedEvent.error.refreshFailed')
    ).toBeInTheDocument()
    expect(screen.getByText('Jane Doe')).toBeInTheDocument()
    expect(screen.queryByText('guest@example.com')).not.toBeInTheDocument()

    await submitGuestRegistration()

    expect(await screen.findByText('guest@example.com')).toBeInTheDocument()
    expect(
      screen.queryByText('sharedEvent.error.refreshFailed')
    ).not.toBeInTheDocument()
  })

  it('does not restart the initial load when language changes during registration', async () => {
    const load = vi
      .spyOn(SharedEventDao, 'fetchSharedEvent')
      .mockResolvedValueOnce({ eventJSON: makeEventJson() })
      .mockResolvedValueOnce({
        eventJSON: makeEventJson(['guest@example.com'])
      })
    const right = vi
      .spyOn(SharedEventDao, 'fetchEventTokenRight')
      .mockResolvedValue({
        right: 'ADD_ATTENDEE'
      })
    const post = Promise.withResolvers<void>()
    vi.spyOn(SharedEventDao, 'addAttendeeToSharedEvent').mockReturnValue(
      post.promise
    )

    const { changeLanguage } = renderSharedPage(
      '/sharedEvents?eventToken=tok-add'
    )
    await submitGuestRegistration()
    changeLanguage('fr')

    expect(load).toHaveBeenCalledTimes(1)
    expect(right).toHaveBeenCalledTimes(1)
    post.resolve()

    expect(await screen.findByText('guest@example.com')).toBeInTheDocument()
    expect(screen.getByText('sharedEvent.register.success')).toBeInTheDocument()
    expect(load).toHaveBeenCalledTimes(2)
  })
})
