import { useApplyColorScheme } from '@linagora/twake-mui'
import { useEffect } from 'react'
import { useAppSelector } from '@common/app/hooks'
import { THEME_SETTINGS } from './constants'

// Where the common settings own the theme (HIDE_THEME_SELECTOR), the calendar
// follows their core.theme. Elsewhere the theme is the one picked in the
// settings of the calendar, kept by this browser.
export function ColorSchemeSync(): null {
  const theme = useAppSelector(state => state.user.coreConfig.theme)
  const applyColorScheme = useApplyColorScheme()

  useEffect(() => {
    if (!window.HIDE_THEME_SELECTOR) return
    // Not loaded yet, or a backend without the setting: keep the current mode
    if (theme === undefined) return
    applyColorScheme(
      theme !== null && THEME_SETTINGS.includes(theme) ? theme : 'auto'
    )
  }, [theme, applyColorScheme])

  return null
}
