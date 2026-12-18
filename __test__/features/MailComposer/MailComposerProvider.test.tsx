import type { MailComposeEvents } from '@common/features/MailComposer/mailComposeIntent'
import { startMailCompose } from '@common/features/MailComposer/mailComposeIntent'
import { MailComposerProvider } from '@common/features/MailComposer/MailComposerProvider'
import { ChatDockInset } from '@common/features/ChatIntent/ChatIntentProvider'
import { useMailComposer } from '@common/features/MailComposer/useMailComposer'
import { ensureSdkSignedIn } from '@common/utils/sdkSession'
import type { App, Sdk } from '@linagora/twake-sdk'
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../utils/Renderwithproviders'

vi.mock('@common/utils/sdkSession')
vi.mock(
  '@common/features/MailComposer/mailComposeIntent',
  async importOriginal => ({
    ...(await importOriginal<
      typeof import('@common/features/MailComposer/mailComposeIntent')
    >()),
    startMailCompose: vi.fn()
  })
)

const mailApp = {
  slug: 'mailng',
  intents: [{ action: 'CREATE', type: ['io.cozy.mails'], href: '/intents' }]
} as unknown as App

interface Started {
  resolve: (result: unknown) => void
  reject: (error: Error) => void
  stop: ReturnType<typeof vi.fn>
  events: MailComposeEvents
}

let started: Started[] = []

const mockStartMailCompose = (): void => {
  vi.mocked(startMailCompose).mockImplementation(
    (_sdk, _container, { events }) => {
      let resolve!: (result: unknown) => void
      let reject!: (error: Error) => void
      const promise = new Promise((_resolve, _reject) => {
        resolve = _resolve
        reject = _reject
      })
      const stop = vi.fn()
      started.push({ resolve, reject, stop, events })
      return Object.assign(promise, { stop, sendData: vi.fn() })
    }
  )
}

const flush = (): Promise<void> => act(() => Promise.resolve())

const Compose = (): React.JSX.Element | null => {
  const { canComposeMail, composeMail } = useMailComposer()
  if (!canComposeMail) return null
  return (
    <button
      type="button"
      onClick={() =>
        composeMail({ to: ['alice@example.com'], subject: 'Weekly' })
      }
    >
      compose
    </button>
  )
}

interface Rendered {
  sdk: Sdk
  getAllApps: ReturnType<typeof vi.fn>
}

const renderProvider = (apps: App[], chatDockInset = 0): Rendered => {
  const getAllApps = vi.fn().mockResolvedValue(apps)
  const sdk = { getAllApps } as unknown as Sdk
  vi.mocked(ensureSdkSignedIn).mockResolvedValue(sdk)
  renderWithProviders(
    <ChatDockInset.Provider value={chatDockInset}>
      <MailComposerProvider>
        <Compose />
      </MailComposerProvider>
    </ChatDockInset.Provider>,
    {
      user: {
        userData: { email: 'me@twake.app', workplaceFqdn: 'me.twake.app' },
        organiserData: {},
        tokens: { id_token: 'id-token' }
      }
    }
  )
  return { sdk, getAllApps }
}

// The apps read, the provider knows whether to open the dialog
const waitForApps = async ({ getAllApps }: Rendered): Promise<void> => {
  await waitFor(() => expect(getAllApps).toHaveBeenCalled())
  await flush()
}

const openComposer = async (): Promise<Started> => {
  fireEvent.click(screen.getByRole('button', { name: 'compose' }))
  await waitFor(() => expect(started).toHaveLength(1))
  return started[0]
}

describe('MailComposerProvider', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    started = []
    mockStartMailCompose()
    window.MAIL_SPA_URL = 'https://mail.example.com'
    window.open = vi.fn()
  })

  it('opens a new tab when no installed app serves the composer intent', async () => {
    await waitForApps(renderProvider([]))

    fireEvent.click(screen.getByRole('button', { name: 'compose' }))

    expect(window.open).toHaveBeenCalledWith(
      'https://mail.example.com/mailto/?uri=mailto%3Aalice%40example.com&subject=Weekly',
      '_blank',
      'noopener,noreferrer'
    )
    expect(startMailCompose).not.toHaveBeenCalled()
  })

  it('offers no email without Twake Mail, in a dialog or in a tab', async () => {
    window.MAIL_SPA_URL = null as unknown as string
    await waitForApps(renderProvider([]))

    expect(screen.queryByRole('button', { name: 'compose' })).toBe(null)
  })

  it('shows Twake Mail in a dialog and tells the email was sent', async () => {
    const rendered = renderProvider([mailApp])
    expect(ensureSdkSignedIn).toHaveBeenCalledWith(
      'https://me.twake.app',
      'id-token'
    )
    await waitForApps(rendered)
    const { events, resolve } = await openComposer()

    expect(startMailCompose).toHaveBeenCalledWith(
      rendered.sdk,
      screen.getByTestId('mail-composer-frame'),
      expect.objectContaining({
        request: { to: ['alice@example.com'], subject: 'Weekly' },
        frameTitle: 'mailComposer.frameTitle'
      })
    )
    expect(window.open).not.toHaveBeenCalled()
    // A skeleton of the composer shows while Twake Mail loads, hidden
    expect(screen.queryByRole('dialog')).toBeInTheDocument()
    // Laid out under the skeleton, at its width, out of reach of the keyboard
    const frame = screen.getByTestId('mail-composer-frame')
    expect(frame).not.toHaveClass('u-hide')
    expect(frame).toHaveClass('u-pos-absolute')
    expect(frame).toHaveAttribute('inert')
    expect(frame).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByRole('status')).toHaveTextContent('mailComposer.loading')
    const skeleton = screen.getByTestId('mail-composer-skeleton')
    expect(skeleton).toHaveTextContent('alice@example.com')
    // The subject the composer opens with, as its title and subject line
    expect(skeleton).toHaveTextContent('Weekly')
    expect(skeleton).not.toHaveTextContent('mailComposer.subject')
    // The dialog moves by Mail's header, over the frame
    expect(screen.getByRole('dialog')).toContainElement(
      screen.getByTestId('mail-composer-drag-handle')
    )

    act(() => {
      events.onReadyToUse()
      events.onHideCross()
    })
    expect(screen.getByTestId('mail-composer-frame')).not.toHaveClass('u-hide')
    expect(screen.queryByTestId('mail-composer-skeleton')).toBe(null)
    expect(screen.queryByRole('button', { name: 'actions.close' })).toBe(null)

    resolve({ status: 'sent' })
    await flush()
    expect(await screen.findByText('mailComposer.sent')).toBeInTheDocument()
    expect(screen.queryByTestId('mail-composer-frame')).toBe(null)
  })

  it('leaves the calendar usable beside the composer', async () => {
    await waitForApps(renderProvider([mailApp]))
    await openComposer()

    const dialog = screen.getByRole('dialog', { name: 'mailComposer.title' })
    expect(dialog.getAttribute('aria-modal')).toBe('false')
    expect(screen.getByRole('button', { name: 'compose' })).toBeInTheDocument()
  })

  it('docks the composer at the left of the open chats', async () => {
    await waitForApps(renderProvider([mailApp], 600))
    await openComposer()

    const dialog = screen.getByRole('dialog', { name: 'mailComposer.title' })
    expect(getComputedStyle(dialog).marginRight).toBe('600px')
  })

  it('asks before a reload drops the email being written', async () => {
    const reload = (): Event => {
      const event = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(event)
      return event
    }
    await waitForApps(renderProvider([mailApp]))
    expect(reload().defaultPrevented).toBe(false)

    const { resolve } = await openComposer()
    expect(reload().defaultPrevented).toBe(true)

    resolve({ status: 'sent' })
    await flush()
    expect(reload().defaultPrevented).toBe(false)
  })

  it('tells the email was kept in the drafts', async () => {
    await waitForApps(renderProvider([mailApp]))
    const { resolve } = await openComposer()

    resolve({ status: 'draft', draftId: 'd1' })
    await flush()

    expect(await screen.findByText('mailComposer.draft')).toBeInTheDocument()
  })

  it('offers the new tab when Twake Mail cannot be shown', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    await waitForApps(renderProvider([mailApp]))
    const { reject, stop } = await openComposer()

    reject(new Error('Unable to find a service'))
    await flush()

    expect(screen.getByText('mailComposer.unavailable')).toBeInTheDocument()
    expect(stop).toHaveBeenCalled()
    fireEvent.click(
      screen.getByRole('button', { name: 'mailComposer.openInNewTab' })
    )
    expect(window.open).toHaveBeenCalledWith(
      'https://mail.example.com/mailto/?uri=mailto%3Aalice%40example.com&subject=Weekly',
      '_blank',
      'noopener,noreferrer'
    )
    await waitFor(() =>
      expect(screen.queryByTestId('mail-composer-frame')).toBe(null)
    )
  })

  it('gives up on a composer that never shows', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      await waitForApps(renderProvider([mailApp]))
      const { stop } = await openComposer()

      act(() => {
        vi.advanceTimersByTime(30_000)
      })

      expect(screen.getByText('mailComposer.unavailable')).toBeInTheDocument()
      expect(stop).toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('closes the composer from its close button while Twake Mail loads', async () => {
    await waitForApps(renderProvider([mailApp]))
    const { stop } = await openComposer()

    fireEvent.click(screen.getByRole('button', { name: 'actions.close' }))

    await waitFor(() => expect(stop).toHaveBeenCalled())
    await waitFor(() =>
      expect(screen.queryByTestId('mail-composer-frame')).toBe(null)
    )
  })

  it('keeps the email being written on Escape', async () => {
    await waitForApps(renderProvider([mailApp]))
    const { stop } = await openComposer()

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    await flush()

    expect(stop).not.toHaveBeenCalled()
    expect(screen.getByTestId('mail-composer-frame')).toBeInTheDocument()
  })

  it('keeps the email being written when the user asks for another', async () => {
    await waitForApps(renderProvider([mailApp]))
    const { stop } = await openComposer()

    fireEvent.click(screen.getByRole('button', { name: 'compose' }))
    fireEvent.click(
      await screen.findByRole('button', { name: 'mailComposer.replace.keep' })
    )
    await flush()

    expect(stop).not.toHaveBeenCalled()
    expect(started).toHaveLength(1)
  })

  it('writes the other email in place of the one being written', async () => {
    await waitForApps(renderProvider([mailApp]))
    const { stop } = await openComposer()

    fireEvent.click(screen.getByRole('button', { name: 'compose' }))
    fireEvent.click(
      await screen.findByRole('button', {
        name: 'mailComposer.replace.confirm'
      })
    )

    await waitFor(() => expect(started).toHaveLength(2))
    expect(stop).toHaveBeenCalled()
  })

  it('opens the other email when the one being written closes first', async () => {
    await waitForApps(renderProvider([mailApp]))
    const { resolve } = await openComposer()
    fireEvent.click(screen.getByRole('button', { name: 'compose' }))
    await screen.findByRole('button', { name: 'mailComposer.replace.keep' })

    resolve({ status: 'sent' })

    await waitFor(() => expect(started).toHaveLength(2))
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'mailComposer.replace.keep' })
      ).toBe(null)
    )
  })
})
