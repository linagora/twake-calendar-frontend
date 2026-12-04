import { Box, Typography } from '@linagora/twake-mui'
import { useI18n } from 'twake-i18n'
import { useScreenSizeDetection } from '@common/useScreenSizeDetection'
import { DesktopSelectLanguage } from './DesktopLanguageSelector'
import { MobileLanguageSelector } from './MobileLanguageSelector'
import { useLanguageChange } from '@common/features/Settings/hooks/useLanguageChange'
import type { LanguageSelectorProps } from './index.types'

export const LanguageSelector: React.FC<LanguageSelectorProps> = ({
  onLanguageError
}) => {
  const { t } = useI18n()
  const { isTooSmall: isMobile } = useScreenSizeDetection()
  const { currentLanguage, handleLanguageChange } = useLanguageChange({
    onLanguageError
  })

  return (
    <Box className="u-mb-2">
      <Typography variant="h6" component="h2" className="u-mb-half">
        {t('settings.language')}
      </Typography>
      <Typography
        variant="body2"
        className="u-mb-1-half"
        sx={{ color: 'text.secondary' }}
      >
        {t('settings.languageDescription')}
      </Typography>
      {isMobile ? (
        <MobileLanguageSelector
          currentLanguage={currentLanguage}
          onChange={handleLanguageChange}
        />
      ) : (
        <DesktopSelectLanguage
          currentLanguage={currentLanguage}
          onChange={handleLanguageChange}
        />
      )}
    </Box>
  )
}
