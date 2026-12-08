import { HeaderLogo } from '@common/components/HeaderLogo'
import { Box, Button, Link, Typography, useTheme } from '@linagora/twake-mui'
import HelpOutlineIcon from '@mui/icons-material/HelpOutlineOutlined'
import React from 'react'
import { useI18n } from 'twake-i18n'
import { PublicLanguageSelector } from './PublicLanguageSelector'
import { MAIN_CONTENT_ID, SkipLink } from '@common/components/SkipLink/SkipLink'

interface PublicLayoutProps {
  children?: React.ReactNode
}

export const PublicLayout: React.FC<PublicLayoutProps> = ({ children }) => {
  const { t } = useI18n()
  const theme = useTheme()

  const handleHelpClick = (): void => {
    window.open(window.SUPPORT_URL, '_blank', 'noopener,noreferrer')
  }

  return (
    <Box
      className="u-flex u-flex-column u-pos-relative"
      sx={{
        minHeight: '100vh',
        backgroundColor: theme.vars.palette.background.default
      }}
    >
      <SkipLink />
      <Box
        component="header"
        className="u-pos-absolute u-flex u-flex-items-center"
        sx={{
          top: 16,
          right: { xs: 16, sm: 24 },
          gap: 2
        }}
      >
        <PublicLanguageSelector />

        <Button
          variant="text"
          onClick={handleHelpClick}
          sx={{
            textTransform: 'none',
            color: theme.vars.palette.text.secondary,
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            '&:hover': {
              backgroundColor: theme.vars.palette.action.hover,
              color: theme.vars.palette.text.secondary
            }
          }}
        >
          {t('menubar.help')}
          <HelpOutlineIcon sx={{ fontSize: 20 }} />
        </Button>
      </Box>

      <Box
        component="main"
        id={MAIN_CONTENT_ID}
        tabIndex={-1}
        className="u-flex u-flex-justify-center u-flex-items-center"
        sx={{
          flex: 1,
          mt: 8,
          mb: 4
        }}
      >
        {children}
      </Box>

      <Box
        component="footer"
        className="u-flex u-flex-column u-flex-items-center u-pb-2 u-ta-center"
        sx={{
          gap: 1
        }}
      >
        <Link
          href={window.LANDING_PAGE_URL}
          target="_blank"
          rel="noopener noreferrer"
        >
          <HeaderLogo
            role="img"
            aria-label={t('publicLayout.logoAlt')}
            style={{ width: 'auto', height: '32px', marginBottom: '8px' }}
          />
        </Link>
        <Typography variant="body2">{t('publicLayout.title')}</Typography>
        <Typography variant="body2">
          {t('publicLayout.useSubjectTo')}{' '}
          <Link
            href={window.PRIVACY_URL}
            target="_blank"
            rel="noopener noreferrer"
            sx={{
              fontWeight: 600,
              textDecoration: 'underline'
            }}
          >
            {t('publicLayout.privacyPolicy')}
          </Link>{' '}
          {t('publicLayout.and')}{' '}
          <Link
            href={window.TERMS_URL}
            target="_blank"
            rel="noopener noreferrer"
            sx={{
              fontWeight: 600,
              textDecoration: 'underline'
            }}
          >
            {t('publicLayout.termsOfService')}
          </Link>
          {t('publicLayout.dot')}
        </Typography>
      </Box>
    </Box>
  )
}

export default PublicLayout
