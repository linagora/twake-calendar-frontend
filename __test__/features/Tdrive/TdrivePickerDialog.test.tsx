import React from 'react'
import { act, render, screen } from '@testing-library/react'
import { TwakeMuiThemeProvider } from '@linagora/twake-mui'
import { TdrivePickerDialog } from '@common/features/Tdrive/components/TdrivePickerDialog'

vi.mock('twake-i18n', () => ({
  useI18n: () => ({
    t: (key: string) => key
  })
}))

describe('TdrivePickerDialog', () => {
  it('shows the Drive picker skeleton until the intent is ready', async () => {
    let markReady: () => void = () => undefined
    render(
      <TwakeMuiThemeProvider>
        <TdrivePickerDialog
          open
          onClose={vi.fn()}
          containerRef={{ current: null }}
          onReadyToUse={callback => {
            markReady = callback
          }}
        />
      </TwakeMuiThemeProvider>
    )

    expect(
      await screen.findByTestId('drive-picker-skeleton')
    ).toBeInTheDocument()

    act(() => markReady())

    expect(screen.queryByTestId('drive-picker-skeleton')).toBe(null)
  })

  it('keeps the container of the picker in the page while closed, when asked', () => {
    const containerRef = vi.fn()
    render(
      <TwakeMuiThemeProvider>
        <TdrivePickerDialog
          open={false}
          keepMounted
          onClose={vi.fn()}
          containerRef={containerRef}
          onReadyToUse={vi.fn()}
        />
      </TwakeMuiThemeProvider>
    )

    expect(containerRef).toHaveBeenCalledWith(expect.any(HTMLDivElement))
  })

  it('mounts no container while closed by default', () => {
    const containerRef = vi.fn()
    render(
      <TwakeMuiThemeProvider>
        <TdrivePickerDialog
          open={false}
          onClose={vi.fn()}
          containerRef={containerRef}
          onReadyToUse={vi.fn()}
        />
      </TwakeMuiThemeProvider>
    )

    expect(containerRef).not.toHaveBeenCalledWith(expect.any(HTMLDivElement))
  })
})
