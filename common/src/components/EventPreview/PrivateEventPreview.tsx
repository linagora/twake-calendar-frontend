import { Box, Typography } from '@linagora/twake-mui'
import React from 'react'
import { useI18n } from 'twake-i18n'

export const PrivateEventPreview: React.FC = () => {
  const { t } = useI18n()

  return (
    <Box
      className="u-bdrs-4 u-pt-1 u-pb-1 u-flex u-flex-items-center u-flex-justify-center"
      sx={{
        backgroundColor: 'background.default',
        height: 48,
        gap: '16px'
      }}
    >
      <Typography variant="caption" className="u-ta-center">
        {t('eventPreview.privateEvent.hiddenDetails')}
      </Typography>
    </Box>
  )
}
