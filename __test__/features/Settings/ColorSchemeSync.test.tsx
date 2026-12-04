import { ColorSchemeSync } from '@common/features/Settings/ColorSchemeSync'
import '@testing-library/jest-dom'
import { waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../utils/Renderwithproviders'

function renderWithTheme(theme: 'light' | 'dark' | 'contrast'): void {
  renderWithProviders(<ColorSchemeSync />, {
    user: {
      coreConfig: { language: 'en', datetime: { timeZone: 'UTC' }, theme }
    }
  })
}

describe('ColorSchemeSync', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.removeAttribute('data-theme')
  })

  describe('where the common settings own the theme', () => {
    beforeEach(() => {
      window.HIDE_THEME_SELECTOR = true
    })

    it('applies the theme of the user setting', async () => {
      renderWithTheme('dark')

      await waitFor(() => {
        expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
      })
    })

    it('goes back to the light scheme when the setting says so', async () => {
      renderWithTheme('light')

      await waitFor(() => {
        expect(document.documentElement).toHaveAttribute('data-theme', 'light')
      })
    })

    it('applies the high-contrast scheme on the light mode', async () => {
      renderWithTheme('contrast')

      await waitFor(() => {
        expect(document.documentElement).toHaveAttribute(
          'data-theme',
          'contrast'
        )
      })
    })
  })

  it('leaves the theme picked in the calendar when it offers its own picker', async () => {
    window.HIDE_THEME_SELECTOR = false
    renderWithTheme('dark')

    await waitFor(() => {
      expect(document.documentElement).toHaveAttribute('data-theme', 'light')
    })
  })
})
