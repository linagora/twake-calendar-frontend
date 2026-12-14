import { Stack, Typography } from '@linagora/twake-mui'
import EventBusyIcon from '@mui/icons-material/EventBusy'
import SearchOffIcon from '@mui/icons-material/SearchOff'
import type { JSX } from 'react'
import { useI18n } from 'twake-i18n'

export interface PickEmptyStateProps {
  /** True when the user has no coming event, false when none matches the search */
  hasNoEvent: boolean
}

/**
 * The message that there is nothing to choose, centred, with an icon: the
 * user has no coming event, or none matches the search. A `status`, so that a
 * screen reader says it when the search empties the list. Used by
 * PickEventChoices.
 */
export function PickEmptyState({
  hasNoEvent
}: PickEmptyStateProps): JSX.Element {
  const { t } = useI18n()
  const Icon = hasNoEvent ? EventBusyIcon : SearchOffIcon
  return (
    <Stack
      role="status"
      spacing={1}
      className="u-ph-1-half u-pv-3 u-ta-center"
      sx={{ alignItems: 'center' }}
    >
      <Icon sx={{ color: 'text.secondary', fontSize: 40 }} aria-hidden />
      <Typography sx={{ color: 'text.secondary' }}>
        {t(hasNoEvent ? 'event.noEventsToDisplay' : 'search.noResults')}
      </Typography>
    </Stack>
  )
}
