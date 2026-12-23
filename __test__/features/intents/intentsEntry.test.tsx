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
  startLogin: vi.fn(() => Promise.resolve()),
  completeLogin: vi.fn(() => {
    evaluated.push('code exchange')
    return new Promise(() => undefined)
  })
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

  // Back from the SSO for an intent: the code is exchanged before the app is
  // evaluated, so the sign-in runs while it downloads (issue 07 of
  // frontperf, calendar-pick-event)
  it('exchanges the code of the SSO before it loads the intents app', async () => {
    sessionStorage.setItem(
      'redirectState',
      JSON.stringify({
        code_verifier: 'v',
        state: 's',
        returnTo: '/intents?intent=intent-1',
        silent: true
      })
    )
    onTestFinished(() => sessionStorage.removeItem('redirectState'))

    vi.resetModules()
    evaluated.length = 0
    window.history.replaceState(null, '', '/intents/callback?code=c&state=s')
    document.body.innerHTML = '<div id="root"></div>'
    const entry = await import('@intents/index')

    // The entry is evaluated: the exchange started, the app not there yet
    expect(evaluated).toEqual(['code exchange'])
    expect(document.getElementById('root')).toBeEmptyDOMElement()
    await entry.started
    expect(
      await screen.findByRole('main', { name: 'intents' })
    ).toBeInTheDocument()
  })

  // The code is spent by then: a reload of the callback would serve nothing
  it('puts the intent back in the address when the app cannot be loaded', async () => {
    sessionStorage.setItem(
      'redirectState',
      JSON.stringify({
        code_verifier: 'v',
        state: 's',
        returnTo: '/intents?intent=intent-1',
        silent: true
      })
    )
    onTestFinished(() => {
      sessionStorage.removeItem('redirectState')
      vi.doUnmock('@intents/main')
    })
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.doMock('@intents/main', () => {
      throw new Error('chunk lost')
    })

    await boot('/intents/callback?code=c&state=s')

    expect(evaluated).toEqual(['code exchange'])
    expect(window.location.pathname + window.location.search).toBe(
      '/intents?intent=intent-1'
    )
  })

  // The page of the callback runs the entry, then the scripts that bring the
  // app (rsbuild.config.ts): the latter must not exchange the code a second
  // time nor render a second app
  it('only brings the app with the scripts of the callback page', async () => {
    vi.resetModules()
    evaluated.length = 0
    window.history.replaceState(null, '', '/intents/callback?code=c&state=s')
    document.body.innerHTML = '<div id="root"></div>'

    await import('@intents/callback')
    // A render would have shown by then
    await new Promise(resolve => setTimeout(resolve, 50))

    expect(evaluated).not.toContain('code exchange')
    expect(document.getElementById('root')).toBeEmptyDOMElement()
  })
})
