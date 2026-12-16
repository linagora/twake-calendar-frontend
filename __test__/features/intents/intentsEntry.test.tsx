import { screen } from '@testing-library/react'

// The intents page no longer loads the calendar (The Manh Le, Quentin,
// 2026-11-26): it is its own entry of the bundler. Each app is replaced by a
// stand-in whose module records that it was evaluated: an entry that imports
// the other app, even without rendering it, evaluates it.
// The reverse is calendarEntry.test.tsx.
const { evaluated } = vi.hoisted(() => {
  window.SSO_BASE_URL = 'https://sso.example.com'
  window.SSO_CLIENT_ID = 'calendar'
  window.SSO_SCOPE = 'openid email profile'
  window.SSO_REDIRECT_URI = 'https://calendar.example.com/callback'
  window.SSO_POST_LOGOUT_REDIRECT = 'https://calendar.example.com/'
  return { evaluated: [] as string[] }
})

vi.mock('@private/App', () => {
  evaluated.push('calendar')
  return { default: () => <main aria-label="calendar" /> }
})
vi.mock('@intents/IntentsApp', () => {
  evaluated.push('intents')
  return { IntentsApp: () => <main aria-label="intents" /> }
})
vi.mock('@linagora/twake-oidc', async () => ({
  ...(await vi.importActual('@linagora/twake-oidc')),
  configureAuth: vi.fn(),
  startLogin: vi.fn(() => Promise.resolve())
}))

// The page loaded at that address, as a new document
const boot = async (path: string): Promise<void> => {
  vi.resetModules()
  evaluated.length = 0
  window.history.replaceState(null, '', path)
  document.body.innerHTML = '<div id="root"></div>'
  // The app loads once the entry knows the frame stays
  await (
    await import('@intents/index')
  ).started
}

describe('the intents entry', () => {
  it('shows the intents page and never loads the calendar app', async () => {
    await boot('/intents/callback?code=c&state=s')

    expect(
      await screen.findByRole('main', { name: 'intents' })
    ).toBeInTheDocument()
    expect(evaluated).toEqual(['intents'])
  })

  // A new document is never signed in: the frame goes to the SSO before the
  // app is evaluated, its callback boots it (issue 01 of frontperf,
  // calendar-pick-event and calendar-new-event)
  it('sends the frame of an intent to the SSO without loading the intents app', async () => {
    const { startLogin } = await import('@linagora/twake-oidc')
    vi.mocked(startLogin).mockClear()

    await boot('/intents?intent=intent-1')

    await vi.waitFor(() => expect(startLogin).toHaveBeenCalledTimes(1))
    // The dynamic import of the app would have settled by then
    await new Promise(resolve => setTimeout(resolve, 50))
    expect(evaluated).toEqual([])
    expect(document.getElementById('root')).toBeEmptyDOMElement()
  })
})
