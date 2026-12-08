import { useAppSelector } from '@common/app/hooks'
import { Loading } from '@common/components/Loading/Loading'
import { browserDefaultTimeZone } from '@common/utils/timezone'
import { Alert, Box, IconButton, Typography } from '@linagora/twake-mui'
import CloseIcon from '@mui/icons-material/Close'
import type { IntentServiceAPI } from 'cozy-interapp'
import type { JSX } from 'react'
import { useState } from 'react'
import { useI18n } from 'twake-i18n'
import { IntentFrame, useNotifyShown, useSettle } from './IntentFrame'
import type { PickedEvent } from './pickEventIntent'
import { clockOf } from './pick/pickDays'
import { PickEventChoices } from './pick/PickEventChoices'
import { PickSearchField } from './pick/PickSearchField'
import { useComingEvents } from './pick/useComingEvents'
import { usePick } from './pick/usePick'

export interface PickEventIntentPageProps {
  service: IntentServiceAPI
}

/**
 * The events still to come of the user, grouped by day, with a search on
 * their title, alone in the frame of the intent `PICK io.cozy.calendar.events`,
 * drawn in the page (IntentFrame). The title and the search stay at the top
 * while the list scrolls. Choosing one gives the client the event as CREATE
 * does, plus its recurrence (PickedEvent); closed, the client gets null.
 * Nothing is written to the server. Used by IntentPage.
 */
export function PickEventIntentPage({
  service
}: PickEventIntentPageProps): JSX.Element {
  const { t } = useI18n()
  const timezone =
    useAppSelector(state => state.settings.timeZone) ?? browserDefaultTimeZone
  const { coming, isStillOffered } = useComingEvents()
  const settle = useSettle<PickedEvent>(service)
  const { pick, hasFailed, readingUid } = usePick(settle, isStillOffered)
  const [search, setSearch] = useState('')
  useNotifyShown(service, coming.status !== 'loading')

  if (coming.status === 'loading') return <Loading />

  const events = coming.status === 'loaded' ? coming.events : []
  const query = search.trim().toLowerCase()
  const shown = events.filter(event =>
    (event.title ?? '').toLowerCase().includes(query)
  )

  return (
    <IntentFrame service={service}>
      <Box className="u-flex u-flex-items-center u-ph-1-half u-pt-1-half u-pb-half">
        <Typography variant="h5" component="h1" sx={{ flexGrow: 1 }}>
          {t('intents.pick.title')}
        </Typography>
        <IconButton
          size="small"
          aria-label={t('actions.close')}
          onClick={() => settle(null)}
        >
          <CloseIcon />
        </IconButton>
      </Box>
      {coming.status === 'failed' && (
        <Alert severity="error" sx={{ mx: 3, mb: 1 }}>
          {t('error.loadEventsFailed')}
        </Alert>
      )}
      {hasFailed && (
        <Alert severity="error" sx={{ mx: 3, mb: 1 }}>
          {t('error.cannotLoadEvent')}
        </Alert>
      )}
      {events.length > 0 && (
        <Box className="u-ph-1-half u-pb-half">
          <PickSearchField value={search} onChange={setSearch} />
        </Box>
      )}
      {coming.status === 'loaded' && (
        <PickEventChoices
          events={shown}
          hasNoEvent={events.length === 0}
          clock={clockOf(coming.loadedAt, timezone)}
          readingUid={readingUid}
          onPick={pick}
        />
      )}
    </IntentFrame>
  )
}
