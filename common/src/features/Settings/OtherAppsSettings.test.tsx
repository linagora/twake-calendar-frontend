import { fireEvent, screen, waitFor } from '@testing-library/react'

import { renderWithProviders } from '../../../../__test__/utils/Renderwithproviders'

import OtherAppsSettings from './OtherAppsSettings'

describe('OtherAppsSettings', () => {
  it('copies a CalDAV address given as a path against the page origin', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(window.navigator, 'clipboard', {
      value: { writeText },
      configurable: true
    })
    renderWithProviders(
      <OtherAppsSettings
        creationURL="https://alice-settings.example.com/#/app-accounts/new"
        davURL="/dav"
        maxWidth={500}
      />
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'calendar.copyCaldavAccess' })
    )

    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/dav`)
    )
  })
})
