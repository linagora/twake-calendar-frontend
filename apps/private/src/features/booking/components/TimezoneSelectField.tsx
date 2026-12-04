import React from 'react'
import { Box } from '@linagora/twake-mui'
import LanguageIcon from '@mui/icons-material/Language'
import { TimezoneSelector } from '@common/components/Timezone/TimezoneSelector'
import { useI18n } from 'twake-i18n'
import { useScreenSizeDetection } from '@common/useScreenSizeDetection'
import { FieldWithLabel } from '@common/components/Event/components/FieldWithLabel'

interface TimezoneSelectFieldProps {
  timezone: string
  setTimezone: (timezone: string) => void
  isExpanded?: boolean
}

export const TimezoneSelectField: React.FC<TimezoneSelectFieldProps> = ({
  timezone,
  setTimezone,
  isExpanded
}) => {
  const { t } = useI18n()
  const { isTooSmall: isMobile } = useScreenSizeDetection()

  return (
    <FieldWithLabel
      label={isExpanded ? t('event.form.timezone') : ''}
      isExpanded={!!isExpanded && !isMobile}
    >
      <Box className="u-flex u-flex-items-center u-pv-half u-ph-0">
        {!isExpanded && (
          <Box
            className="u-flex u-flex-items-center u-flex-justify-center u-w-1-half u-h-1-half u-o-90"
            sx={{
              mr: 1.5,
              color: theme => `rgb(${theme.vars.palette.text.primaryChannel})`
            }}
          >
            <LanguageIcon />
          </Box>
        )}
        <Box className="u-flex" sx={{ flex: 1 }}>
          <TimezoneSelector
            value={timezone}
            onChange={setTimezone}
            referenceDate={new Date()}
          />
        </Box>
      </Box>
    </FieldWithLabel>
  )
}
