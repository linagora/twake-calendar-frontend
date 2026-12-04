import { Box, Typography } from '@linagora/twake-mui'
import React from 'react'
import { useI18n } from 'twake-i18n'
import logo from '@common/static/noResult-logo.svg'

interface EventLoadErrorProps {
  errorDetail: string | undefined
}

export const EventLoadError: React.FC<EventLoadErrorProps> = ({
  errorDetail
}) => {
  const { t } = useI18n()
  return (
    <Box className="u-p-2 u-ta-center">
      <img src={logo} alt={t('search.noResults')} />
      <Typography color="error" variant="h5">
        {t('error.cannotLoadEvent')}
      </Typography>
      {errorDetail && (
        <Typography
          color="text.secondary"
          variant="body2"
          className="u-mt-half"
        >
          {errorDetail}
        </Typography>
      )}
    </Box>
  )
}

interface PreviewContainerProps {
  children: React.ReactNode
}

export const PreviewContainer: React.FC<PreviewContainerProps> = ({
  children
}) => (
  <Box
    className="u-bdrs-6 u-w-100 u-flex u-flex-column"
    sx={{
      backgroundColor: 'background.paper',
      maxWidth: '600px',
      padding: { xs: '24px', sm: '32px' },
      gap: 2
    }}
  >
    {children}
  </Box>
)
