import { useAppDispatch } from '@common/app/hooks'
import { Box, IconButton, Tab, Tabs } from '@linagora/twake-mui'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import { useI18n } from 'twake-i18n'
import { SettingsSubTab, SidebarNavItem } from './SettingsPage'
import './SettingsPage.styl'
import { setView } from './SettingsSlice'
import { useScreenSizeDetection } from '@common/useScreenSizeDetection'

const tabsSx = {
  '& .MuiTab-root': {
    color: 'text.primary',
    textTransform: 'none',
    fontWeight: 600,
    fontSize: '24px'
  },
  '& .MuiTab-root.Mui-selected': { color: 'text.primary' },
  '& .MuiTabs-indicator': { backgroundColor: 'primary.main' }
} as const

const mobileTabsSx = {
  '& .MuiTab-root': { fontSize: '17px' }
} as const

export const SettingsHeader: React.FC<{
  activeNavItem?: SidebarNavItem
  activeSettingsSubTab: SettingsSubTab
  handleSettingsSubTabChange: (
    _event: React.SyntheticEvent,
    newValue: SettingsSubTab
  ) => void
}> = ({ activeNavItem, activeSettingsSubTab, handleSettingsSubTabChange }) => {
  const dispatch = useAppDispatch()
  const { t } = useI18n()
  const { isTooSmall: isMobile } = useScreenSizeDetection()

  const handleBackClick = (): void => {
    dispatch(setView('calendar'))
  }

  return (
    <Box className="settings-content-header">
      {!isMobile && (
        <IconButton
          onClick={handleBackClick}
          aria-label={t('settings.back') || 'Back to calendar'}
          className="back-button"
        >
          <ArrowBackIcon color="inherit" sx={{ fontSize: 28 }} />
        </IconButton>
      )}
      {activeNavItem === 'settings' && (
        <Tabs
          value={activeSettingsSubTab}
          onChange={handleSettingsSubTabChange}
          sx={isMobile ? mobileTabsSx : tabsSx}
        >
          <Tab value="settings" label={t('settings.title')} />
          <Tab value="notifications" label={t('settings.notifications')} />
        </Tabs>
      )}
    </Box>
  )
}
