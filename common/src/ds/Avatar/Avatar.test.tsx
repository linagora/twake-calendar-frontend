import { render as renderRaw, screen } from '@testing-library/react'
import { TwakeMuiThemeProvider } from '@linagora/twake-mui'
import type { ReactElement } from 'react'
import React from 'react'

import { Avatar } from './Avatar'

// twake-mui draws its Avatar from the variables of its theme, as in the app
const renderInTheme = (ui: ReactElement) =>
  renderRaw(ui, { wrapper: TwakeMuiThemeProvider })

describe('Avatar', () => {
  it('has no size class without a size, so sx sizes it', () => {
    renderInTheme(<Avatar data-testid="avatar">TP</Avatar>)
    expect(screen.getByTestId('avatar').className).not.toMatch(/size-/)
  })

  it('keeps the size class of a twake-mui size', () => {
    renderInTheme(
      <Avatar data-testid="avatar" size="s">
        TP
      </Avatar>
    )
    expect(screen.getByTestId('avatar')).toHaveClass('size-s')
  })

  it('ignores a colour that is not a twake-mui one', () => {
    renderInTheme(
      <Avatar data-testid="avatar" color="linear-gradient(red, blue)">
        TP
      </Avatar>
    )
    expect(screen.getByTestId('avatar')).not.toHaveStyle({
      background: 'linear-gradient(red, blue)'
    })
  })
})
