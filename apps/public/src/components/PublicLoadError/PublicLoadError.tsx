import { Box, Typography } from '@linagora/twake-mui'
import React from 'react'
import logo from '@common/static/noResult-logo.svg'
import { useI18n } from 'twake-i18n'
import { useDocumentTitle } from '@common/hooks/useDocumentTitle'

export interface PublicLoadErrorProps {
  title: string
  detailMessage?: string
  action?: React.ReactNode
}

export const PublicLoadError: React.FC<PublicLoadErrorProps> = ({
  title,
  detailMessage,
  action
}) => {
  const { t } = useI18n()
  // The page never got the name of what it failed to load: the error names it
  useDocumentTitle(title)

  return (
    <Box className="u-p-2 u-ta-center">
      <img src={logo} alt={t('search.noResults')} />
      <Typography color="error" variant="h5">
        {title}
      </Typography>
      {detailMessage && (
        <Typography
          color="text.secondary"
          variant="body2"
          className="u-mt-half"
        >
          {detailMessage}
        </Typography>
      )}
      {action && (
        <Box className="u-mt-1-half u-flex u-flex-justify-center">{action}</Box>
      )}
    </Box>
  )
}
