import { IconButton, InputAdornment, TextField } from '@linagora/twake-mui'
import ClearIcon from '@mui/icons-material/Clear'
import SearchIcon from '@mui/icons-material/Search'
import type { JSX } from 'react'
import { useRef } from 'react'
import { useI18n } from 'twake-i18n'

export interface PickSearchFieldProps {
  value: string
  onChange: (value: string) => void
}

// A phone would open its keyboard over the list
const hasTouchScreen = (): boolean =>
  !!window.matchMedia?.('(pointer: coarse)').matches

// The native clear button of a search input would double ours
const hideNativeClearSx = {
  '& input::-webkit-search-cancel-button': { display: 'none' }
}

/**
 * The search field of the list: a magnifier at its start, a clear button once
 * it holds text (focus goes back to the field), focused on opening where there
 * is a mouse. Used by PickEventIntentPage.
 */
export function PickSearchField({
  value,
  onChange
}: PickSearchFieldProps): JSX.Element {
  const { t } = useI18n()
  const inputRef = useRef<HTMLInputElement>(null)
  const clear = (): void => {
    onChange('')
    inputRef.current?.focus()
  }
  return (
    <TextField
      type="search"
      size="small"
      fullWidth
      autoFocus={!hasTouchScreen()}
      value={value}
      onChange={event => onChange(event.target.value)}
      placeholder={t('common.search')}
      sx={hideNativeClearSx}
      slotProps={{
        htmlInput: { 'aria-label': t('common.search') },
        input: {
          inputRef,
          startAdornment: (
            <InputAdornment position="start">
              <SearchIcon fontSize="small" />
            </InputAdornment>
          ),
          endAdornment: value && (
            <InputAdornment position="end">
              <IconButton
                size="small"
                edge="end"
                aria-label={t('common.clear')}
                onClick={clear}
              >
                <ClearIcon fontSize="small" />
              </IconButton>
            </InputAdornment>
          )
        }
      }}
    />
  )
}
