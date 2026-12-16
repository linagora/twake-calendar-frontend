import { useApplyColorScheme } from '@linagora/twake-mui'
import { useEffect } from 'react'
import { useAppSelector } from '@common/app/hooks'
import { THEME_SETTINGS } from './constants'

export function ColorSchemeSync(): null {
  const theme = useAppSelector(state => state.user.coreConfig.theme)
  const applyColorScheme = useApplyColorScheme()

  useEffect(() => {
    // Not loaded yet, or a backend without the setting: keep the current mode
    if (theme === undefined) return
    applyColorScheme(
      theme !== null && THEME_SETTINGS.includes(theme) ? theme : 'auto'
    )
  }, [theme, applyColorScheme])

  return null
}
