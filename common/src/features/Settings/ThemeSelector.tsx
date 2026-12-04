import {
  MobileSelector,
  MobileSelectorHandle
} from '@common/components/MobileSelector'
import { ListItemText } from '@common/ds/ListItemText/ListItemText'
import {
  Box,
  FormControl,
  List,
  ListItem,
  ListItemButton,
  MenuItem,
  Select,
  Typography,
  useApplyColorScheme,
  useColorScheme,
  useTheme
} from '@linagora/twake-mui'
import { Check as CheckIcon } from '@mui/icons-material'
import { useRef, type ReactElement } from 'react'
import { useI18n } from 'twake-i18n'
import { useScreenSizeDetection } from '@common/useScreenSizeDetection'
import { THEME_SETTINGS, type ThemeSetting } from './constants'

// the bottom sheet the Language and Time zone fields open on a phone
function MobileThemeSelector({
  value,
  onChange
}: {
  value: ThemeSetting
  onChange: (theme: ThemeSetting) => void
}): ReactElement {
  const { t } = useI18n()
  const theme = useTheme()
  const selectorRef = useRef<MobileSelectorHandle>(null)

  const handleChange = (setting: ThemeSetting): void => {
    onChange(setting)
    selectorRef.current?.onClose()
  }

  return (
    <MobileSelector
      ref={selectorRef}
      label={t('settings.theme')}
      displayText={t(`settings.themes.${value}`)}
    >
      <List sx={{ overflow: 'auto', flex: 1, pt: 0 }}>
        {THEME_SETTINGS.map(setting => (
          <ListItem key={setting} disablePadding>
            <ListItemButton
              selected={value === setting}
              aria-selected={value === setting}
              onClick={() => handleChange(setting)}
              sx={{ py: 1 }}
            >
              <ListItemText
                primary={
                  <Typography>{t(`settings.themes.${setting}`)}</Typography>
                }
              />
              {value === setting && (
                <CheckIcon
                  sx={{
                    color: theme.vars.palette.primary.main,
                    fontSize: '20px'
                  }}
                />
              )}
            </ListItemButton>
          </ListItem>
        ))}
      </List>
    </MobileSelector>
  )
}

// The theme this browser shows. The calendar keeps it to itself: it does not
// read nor write core.theme, which the common settings own.
function useCurrentThemeSetting(): ThemeSetting {
  const { mode, lightColorScheme } = useColorScheme()
  if (lightColorScheme === 'contrast') return 'contrast'
  if (mode === 'light' || mode === 'dark') return mode
  return 'auto'
}

export function ThemeSelector({
  inputMinWidth
}: {
  inputMinWidth: string | number
}): ReactElement {
  const { t } = useI18n()
  const { isTooSmall: isMobile } = useScreenSizeDetection()
  const currentTheme = useCurrentThemeSetting()
  const applyColorScheme = useApplyColorScheme()

  return (
    <Box sx={{ mb: 4 }}>
      <Typography variant="h6" component="h2" sx={{ mb: 1 }}>
        {t('settings.theme')}
      </Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary', mb: 3 }}>
        {t('settings.themeDescription')}
      </Typography>
      {isMobile ? (
        <MobileThemeSelector value={currentTheme} onChange={applyColorScheme} />
      ) : (
        <FormControl size="small" sx={{ minWidth: inputMinWidth }}>
          <Select
            value={currentTheme}
            onChange={e => applyColorScheme(e.target.value)}
            variant="outlined"
            aria-label={t('settings.themeSelector')}
          >
            {THEME_SETTINGS.map(theme => (
              <MenuItem key={theme} value={theme}>
                {t(`settings.themes.${theme}`)}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      )}
    </Box>
  )
}
