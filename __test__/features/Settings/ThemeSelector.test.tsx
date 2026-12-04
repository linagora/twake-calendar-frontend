import type { Mock } from 'vitest'
import SettingsPage from '@common/features/Settings/SettingsPage'
import { useScreenSizeDetection } from '@common/useScreenSizeDetection'
import { api } from '@common/utils/apiUtils'
import '@testing-library/jest-dom'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../utils/Renderwithproviders'

vi.mock('@common/utils/apiUtils')
vi.mock('@common/useScreenSizeDetection', () => ({
  useScreenSizeDetection: vi.fn(() => ({
    isTooSmall: false,
    isTablet: false
  }))
}))

function makeState(
  theme?: 'light' | 'dark' | 'contrast' | 'auto' | null
): object {
  return {
    user: {
      userData: {
        sub: 'test',
        email: 'test@test.com',
        family_name: 'Doe',
        name: 'John',
        sid: 'mockSid',
        openpaasId: '667037022b752d0026472254'
      },
      organiserData: null,
      tokens: null,
      coreConfig: {
        language: 'en',
        datetime: { timeZone: 'UTC' },
        ...(theme !== undefined ? { theme } : {})
      },
      alarmEmailsEnabled: false,
      loading: false,
      error: null
    },
    settings: {
      language: 'en',
      timeZone: 'UTC',
      isBrowserDefaultTimeZone: false,
      view: 'settings'
    }
  }
}

async function chooseTheme(name: RegExp): Promise<void> {
  fireEvent.mouseDown(screen.getByLabelText('settings.themeSelector'))
  fireEvent.click(await screen.findByRole('option', { name }))
}

describe('ThemeSelector', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    ;(useScreenSizeDetection as Mock).mockReturnValue({
      isTooSmall: false,
      isTablet: false
    })
    window.HIDE_THEME_SELECTOR = false
    // The theme picked in a test stays in the storage of the browser
    localStorage.clear()
    document.documentElement.removeAttribute('data-theme')
  })

  it('applies the chosen theme in this browser, without saving core.theme', async () => {
    const { store } = renderWithProviders(<SettingsPage />, makeState('light'))

    await chooseTheme(/settings.themes.dark/)

    await waitFor(() => {
      expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
    })
    expect(api.patch).not.toHaveBeenCalled()
    expect(store.getState().user.coreConfig.theme).toBe('light')
  })

  it('offers the high-contrast scheme', async () => {
    renderWithProviders(<SettingsPage />, makeState(null))

    await chooseTheme(/settings.themes.contrast/)

    await waitFor(() => {
      expect(document.documentElement).toHaveAttribute('data-theme', 'contrast')
    })
    expect(api.patch).not.toHaveBeenCalled()
  })

  it('shows the theme of this browser, not the one of the common settings', () => {
    ;(useScreenSizeDetection as Mock).mockReturnValue({
      isTooSmall: true,
      isTablet: false
    })
    renderWithProviders(<SettingsPage />, makeState('dark'))

    expect(
      screen.getByRole('button', {
        name: 'settings.theme: settings.themes.light'
      })
    ).toBeInTheDocument()
  })

  it('is hidden where common settings own the theme', () => {
    window.HIDE_THEME_SELECTOR = true
    renderWithProviders(<SettingsPage />, makeState('dark'))

    expect(screen.queryByLabelText('settings.themeSelector')).toBe(null)
  })

  it('opens a bottom sheet of the themes on a phone, as Language does', async () => {
    ;(useScreenSizeDetection as Mock).mockReturnValue({
      isTooSmall: true,
      isTablet: false
    })
    renderWithProviders(<SettingsPage />, makeState(null))

    expect(screen.queryByLabelText('settings.themeSelector')).toBe(null)
    fireEvent.click(
      screen.getByRole('button', { name: /settings.themes.light/ })
    )
    fireEvent.click(
      await screen.findByRole('button', { name: /settings.themes.dark/ })
    )

    await waitFor(() => {
      expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
    })
    expect(api.patch).not.toHaveBeenCalled()
  })

  it('names the phone Theme and Language fields after what they set', () => {
    ;(useScreenSizeDetection as Mock).mockReturnValue({
      isTooSmall: true,
      isTablet: false
    })
    renderWithProviders(<SettingsPage />, makeState(null))

    const theme = screen.getByRole('button', {
      name: 'settings.theme: settings.themes.light'
    })
    expect(theme).toHaveAttribute('aria-haspopup', 'dialog')
    expect(theme).toHaveAttribute('aria-expanded', 'false')
    expect(
      screen.getByRole('button', { name: 'settings.language: English' })
    ).toHaveAttribute('aria-haspopup', 'dialog')

    fireEvent.click(theme)

    expect(theme).toHaveAttribute('aria-expanded', 'true')
  })
})
