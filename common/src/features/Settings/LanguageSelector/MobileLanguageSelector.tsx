import React, { useRef } from 'react'
import { AVAILABLE_LANGUAGES } from '@common/features/Settings/constants'
import { EventChange, LanguageSelectorInputProps } from './index.types'
import {
  MobileSelector,
  MobileSelectorHandle
} from '@common/components/MobileSelector'
import {
  Box,
  List,
  ListItem,
  ListItemButton,
  Typography,
  useTheme
} from '@linagora/twake-mui'
import { ListItemText } from '@common/ds/ListItemText/ListItemText'
import { Check as CheckIcon } from '@mui/icons-material'
import { useI18n } from 'twake-i18n'

export const MobileLanguageSelector: React.FC<LanguageSelectorInputProps> = ({
  currentLanguage,
  onChange
}) => {
  const { t } = useI18n()
  const theme = useTheme()
  const selectorRef = useRef<MobileSelectorHandle>(null)

  const currentLabel =
    AVAILABLE_LANGUAGES.find(({ code }) => code === currentLanguage)?.label ??
    currentLanguage

  const handleChange = (event: EventChange): void => {
    onChange(event)
    selectorRef.current?.onClose()
  }

  return (
    <MobileSelector
      ref={selectorRef}
      label={t('settings.language')}
      displayText={currentLabel}
    >
      <List sx={{ overflow: 'auto', flex: 1, pt: 0 }}>
        {AVAILABLE_LANGUAGES.map(({ code, label }) => (
          <ListItem key={code} value={code} disablePadding>
            <ListItemButton
              selected={currentLanguage === code}
              aria-selected={currentLanguage === code}
              onClick={() =>
                handleChange({ target: { value: code } } as EventChange)
              }
              sx={{ py: 1 }}
            >
              <ListItemText
                primary={
                  <Box className="u-flex u-flex-items-center">
                    <Typography lang={code}>{label}</Typography>
                  </Box>
                }
              />
              {currentLanguage === code && (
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
