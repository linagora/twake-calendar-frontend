import {
  ChatDockInset,
  ChatIntentContext,
  ChatIntentProvider
} from '@common/features/ChatIntent/ChatIntentProvider'
import { ensureSdkSignedIn } from '@common/utils/sdkSession'
import type { Sdk } from '@linagora/twake-sdk'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { useContext } from 'react'
import { setTokens } from '@common/features/User/UserSlice'
import { renderWithProviders } from '../../utils/Renderwithproviders'

vi.mock('@common/utils/sdkSession')

const email = 'colleague@example.com'
const secondEmail = 'another@example.com'
const extraEmails = ['third', 'fourth', 'fifth', 'sixth'].map(
  name => name + '@example.com'
)
const fallbackUrl = 'https://legacy-chat.example.com'
const serviceOrigin = 'https://chat.example.com'
const intentId = 'chat-1'
const chatApps = [
  { intents: [{ action: 'OPEN', type: ['io.cozy.chat.conversations'] }] }
]

beforeEach(() => {
  vi.clearAllMocks()
})

function OpenChat(): React.ReactElement | null {
  const openChat = useContext(ChatIntentContext)
  const dockInset = useContext(ChatDockInset)
  return openChat ? (
    <>
      <span data-testid="dock-inset">{dockInset}</span>
      <button type="button" onClick={() => openChat(email, fallbackUrl)}>
        chat
      </button>
      <button type="button" onClick={() => openChat(secondEmail, fallbackUrl)}>
        second chat
      </button>
      {extraEmails.map(address => (
        <button
          key={address}
          type="button"
          onClick={() => openChat(address, fallbackUrl)}
        >
          {address}
        </button>
      ))}
    </>
  ) : null
}

let chatStore: ReturnType<typeof renderWithProviders>['store']

function renderChat(
  canSignIn = true,
  apps: unknown[] = chatApps
): ReturnType<typeof vi.fn> {
  let sequence = 0
  const fetchJSON = vi.fn().mockImplementation(async () => {
    const id = `chat-${++sequence}`
    return {
      data: {
        id,
        attributes: {
          services: [{ href: `${serviceOrigin}/intents?intent=${id}` }]
        }
      }
    }
  })
  vi.mocked(ensureSdkSignedIn).mockResolvedValue({
    fetchJSON,
    getAllApps: vi.fn().mockResolvedValue(apps)
  } as unknown as Sdk)
  ;({ store: chatStore } = renderWithProviders(
    <ChatIntentProvider>
      <OpenChat />
    </ChatIntentProvider>,
    {
      user: {
        userData: { email: 'me@example.com', workplaceFqdn: 'me.example.com' },
        organiserData: {},
        ...(canSignIn ? { tokens: { id_token: 'id-token' } } : {})
      }
    }
  ))
  return fetchJSON
}

async function openFrame(): Promise<HTMLIFrameElement> {
  fireEvent.click(await screen.findByRole('button', { name: 'chat' }))
  return screen.findByTitle<HTMLIFrameElement>('chatIntent.title')
}

function send(
  frame: HTMLIFrameElement,
  event: string,
  result?: { chatDockAction: 'minimize' | 'restore' }
): void {
  const frameIntentId = new URL(frame.src).searchParams.get('intent')
  act(() => {
    window.dispatchEvent(
      new MessageEvent('message', {
        source: frame.contentWindow,
        origin: serviceOrigin,
        data: { type: `intent-${frameIntentId}:${event}`, result }
      })
    )
  })
}

it('opens the Chat service, passes the attendee email and closes with the room', async () => {
  const fetchJSON = renderChat()
  const permissionsAtInsertion: string[] = []
  const appendChild = Node.prototype.appendChild
  const observeInsertion = vi
    .spyOn(Node.prototype, 'appendChild')
    .mockImplementation(function (this: Node, child) {
      if (child instanceof HTMLIFrameElement && child.matches('.coz-intent')) {
        permissionsAtInsertion.push(child.allow)
      }
      return appendChild.call(this, child)
    })
  const frame = await openFrame().finally(() => observeInsertion.mockRestore())
  expect(permissionsAtInsertion).toEqual([
    'clipboard-write; camera; microphone'
  ])
  expect(ensureSdkSignedIn).toHaveBeenCalledWith(
    'https://me.example.com',
    'id-token'
  )
  const view = frame.contentWindow
  if (!view) throw new Error('Expected an intent frame')
  const postMessage = vi.spyOn(view, 'postMessage')

  expect(fetchJSON).toHaveBeenCalledWith(
    '/intents',
    expect.objectContaining({
      method: 'POST',
      body: expect.stringContaining('io.cozy.chat.conversations')
    })
  )
  expect(frame.allow).toContain('microphone')
  send(frame, 'ready')
  const panel = screen.getByRole('region', { name: /tooltip.openChat/ })
  const expandedSize = { width: '544px', height: '560px' }
  expect(panel).toHaveStyle(expandedSize)
  expect(screen.getByRole('status')).toHaveTextContent('chatIntent.loading')
  expect(screen.getByTestId('chat-conversation-skeleton')).toBeVisible()
  expect(postMessage).toHaveBeenCalledWith(
    { email, chatDock: true },
    serviceOrigin
  )
  send(frame, 'readyToUse')
  expect(panel).toHaveStyle(expandedSize)
  expect(screen.queryByRole('status')).toBeNull()
  expect(screen.queryByTestId('chat-conversation-skeleton')).toBeNull()
  send(frame, 'done')
  await waitFor(() => expect(screen.queryByRole('region')).toBeNull())
})

it('tells the width the dock takes, for the Mail composer to dock beside it', async () => {
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(560)
  renderChat()
  expect(await screen.findByTestId('dock-inset')).toHaveTextContent('0')
  const frame = await openFrame()
  await waitFor(() =>
    expect(screen.getByTestId('dock-inset')).toHaveTextContent('568')
  )
  send(frame, 'ready')
  send(frame, 'done')
  await waitFor(() =>
    expect(screen.getByTestId('dock-inset')).toHaveTextContent('0')
  )
})

it('docks at bottom right and minimizes to the avatar without replacing the frame', async () => {
  renderChat()
  const frame = await openFrame()
  if (!frame.contentWindow) throw new Error('Expected an intent frame')
  const messages = vi.spyOn(frame.contentWindow, 'postMessage')
  send(frame, 'ready')
  send(frame, 'readyToUse')
  const panel = screen.getByRole('region', { name: /tooltip.openChat/ })
  expect(panel.parentElement).toHaveStyle({
    position: 'fixed',
    right: '8px',
    bottom: '8px',
    flexDirection: 'row-reverse'
  })
  expect(screen.queryByText('chatIntent.title')).toBeNull()

  send(frame, 'result', { chatDockAction: 'minimize' })
  expect(panel).toHaveStyle({ width: '48px', height: '48px' })
  expect(messages).toHaveBeenLastCalledWith(
    { type: `intent-${intentId}:data`, data: { chatDockMinimized: true } },
    serviceOrigin
  )

  send(frame, 'result', { chatDockAction: 'restore' })
  expect(panel).not.toHaveStyle({ width: '48px' })
  expect(messages).toHaveBeenLastCalledWith(
    { type: `intent-${intentId}:data`, data: { chatDockMinimized: false } },
    serviceOrigin
  )
  expect(screen.getByTitle('chatIntent.title')).toBe(frame)
})

it('keeps different attendees open and restores or closes only the requested chat', async () => {
  const fetchJSON = renderChat()
  const first = await openFrame()
  send(first, 'ready')
  send(first, 'readyToUse')

  fireEvent.click(screen.getByRole('button', { name: 'second chat' }))
  await waitFor(() =>
    expect(screen.getAllByTitle('chatIntent.title')).toHaveLength(2)
  )
  const second = screen.getAllByTitle<HTMLIFrameElement>('chatIntent.title')[1]
  if (!second) throw new Error('Expected a second intent frame')
  send(second, 'ready')
  send(second, 'readyToUse')
  expect(fetchJSON).toHaveBeenCalledTimes(2)

  send(first, 'result', { chatDockAction: 'minimize' })
  expect(first.closest('section')).toHaveStyle({ width: '48px' })
  expect(second.closest('section')).not.toHaveStyle({ width: '48px' })
  fireEvent.click(screen.getByRole('button', { name: 'chat' }))
  expect(first.closest('section')).not.toHaveStyle({ width: '48px' })
  expect(screen.getAllByTitle('chatIntent.title')).toEqual([first, second])
  expect(fetchJSON).toHaveBeenCalledTimes(2)

  send(second, 'done')
  await waitFor(() =>
    expect(screen.getAllByTitle('chatIntent.title')).toEqual([first])
  )
})

it('keeps two expanded chats, stacks three avatars, and restores an overflow chat', async () => {
  const fetchJSON = renderChat()
  const labels = ['chat', 'second chat', ...extraEmails]
  const frames: HTMLIFrameElement[] = []
  await screen.findByRole('button', { name: 'chat' })
  for (const label of labels) {
    fireEvent.click(screen.getByRole('button', { name: label }))
    await waitFor(() =>
      expect(screen.getAllByTitle('chatIntent.title')).toHaveLength(
        frames.length + 1
      )
    )
    const frame =
      screen.getAllByTitle<HTMLIFrameElement>('chatIntent.title')[frames.length]
    if (!frame) throw new Error('Expected a chat frame')
    frames.push(frame)
    send(frame, 'ready')
    send(frame, 'readyToUse')
  }

  const panels = frames.map(frame => {
    const panel = frame.closest('section')
    if (!panel) throw new Error('Expected a chat panel')
    return panel
  })
  expect(panels[0]).toHaveStyle({ display: 'none' })
  expect(panels[1]).toHaveStyle({ bottom: '136px', width: '48px' })
  expect(panels[2]).toHaveStyle({ bottom: '76px', width: '48px' })
  expect(panels[3]).toHaveStyle({ bottom: '16px', width: '48px' })
  expect(panels[4]).not.toHaveStyle({ width: '48px' })
  expect(panels[5]).not.toHaveStyle({ width: '48px' })

  fireEvent.click(
    screen.getByRole('button', { name: /chatIntent.moreMinimized/ })
  )
  fireEvent.click(screen.getByRole('menuitem', { name: email }))
  expect(panels[0]).not.toHaveStyle({ width: '48px' })
  expect(panels[4]).toHaveStyle({ width: '48px' })
  expect(panels[5]).not.toHaveStyle({ width: '48px' })
  expect(fetchJSON).toHaveBeenCalledTimes(6)
  expect(screen.getAllByTitle('chatIntent.title')).toEqual(frames)

  const formerExpanded = panels[4]
  if (!formerExpanded) throw new Error('Expected minimized chat')
  fireEvent.click(
    within(formerExpanded).getByRole('button', { name: 'actions.close' })
  )
  expect(screen.getAllByTitle('chatIntent.title')).toEqual(
    frames.filter((_, index) => index !== 4)
  )
  expect(
    screen.queryByRole('button', { name: /chatIntent.moreMinimized/ })
  ).toBeNull()
})

it('reveals the separate call overlay only for messages from the chat frame', async () => {
  renderChat()
  const frame = await openFrame()
  send(frame, 'ready')
  send(frame, 'readyToUse')
  const overlay = screen.getByTitle('chatIntent.callSetup')
  expect(overlay).toHaveAttribute('name', `${frame.name}:overlay`)
  expect(overlay).toHaveAttribute(
    'src',
    `${serviceOrigin}/intents/overlay.html`
  )
  expect(overlay).toHaveAttribute('aria-hidden', 'true')
  const report = (source: Window | null, region: 'full' | []): void => {
    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          source,
          origin: serviceOrigin,
          data: { type: 'twake-embed:overlay-region', region }
        })
      )
    })
  }
  report(window, 'full')
  expect(overlay).toHaveAttribute('aria-hidden', 'true')
  report(frame.contentWindow, 'full')
  expect(overlay).not.toHaveAttribute('aria-hidden')
  expect(screen.getByTitle('chatIntent.title')).toBe(frame)
  report(frame.contentWindow, [])
  expect(overlay).toHaveAttribute('aria-hidden', 'true')
})

it('starts a replaced intent from the skeleton, without the old call overlay', async () => {
  const fetchJSON = renderChat()
  const frame = await openFrame()
  send(frame, 'ready')
  send(frame, 'readyToUse')
  act(() => {
    window.dispatchEvent(
      new MessageEvent('message', {
        source: frame.contentWindow,
        origin: serviceOrigin,
        data: { type: 'twake-embed:overlay-region', region: 'full' }
      })
    )
  })
  expect(screen.getByTitle('chatIntent.callSetup')).not.toHaveAttribute(
    'aria-hidden'
  )

  act(() => {
    chatStore.dispatch(setTokens({ id_token: 'renewed-token' }))
  })
  await waitFor(() => expect(fetchJSON).toHaveBeenCalledTimes(2))
  expect(screen.getByTestId('chat-conversation-skeleton')).toBeVisible()
  expect(screen.getByTitle('chatIntent.callSetup')).toHaveAttribute(
    'aria-hidden',
    'true'
  )
})

it('offers the legacy chat link when the conversation cannot be opened', async () => {
  renderChat()
  const frame = await openFrame()
  send(frame, 'ready')
  send(frame, 'cancel')
  expect(
    await screen.findByRole('link', { name: 'chatIntent.openInNewTab' })
  ).toHaveAttribute('href', fallbackUrl)
})

it('leaves the chat to its link without a workplace session', async () => {
  renderChat(false)
  await waitFor(() => expect(ensureSdkSignedIn).not.toHaveBeenCalled())
  expect(screen.queryByRole('button', { name: 'chat' })).toBeNull()
})

it('leaves the chat to its link when no app of the platform serves it', async () => {
  renderChat(true, [])
  await waitFor(() => expect(ensureSdkSignedIn).toHaveBeenCalled())
  expect(screen.queryByRole('button', { name: 'chat' })).toBeNull()
})
