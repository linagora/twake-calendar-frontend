import { EventPreviewDetails } from '@/components/EventPreview/EventPreviewDetails'
import { PublicLoadError } from '@/components/PublicLoadError'
import { EventPreviewTitleRow } from '@common/components/EventPreview/EventPreviewTitleRow'
import { Loading } from '@common/components/Loading/Loading'
import { TimezoneSelector } from '@common/components/Timezone/TimezoneSelector'
import { useDocumentTitle } from '@common/hooks/useDocumentTitle'
import { browserDefaultTimeZone } from '@common/utils/timezone'
import { Alert, Box } from '@linagora/twake-mui'
import LanguageOutlinedIcon from '@mui/icons-material/LanguageOutlined'
import React, { useState } from 'react'
import { useSearchParams } from 'react-router'
import { useI18n } from 'twake-i18n'
import { PreviewContainer } from './components/EventPreviewShared'
import { SharedEventRegistrationForm } from './components/SharedEventRegistrationForm'
import { useFetchSharedEvent } from './hooks/useFetchSharedEvent'
import { getSanitizedHttpErrorMessage } from './hooks/useEventDetailError'

export const SharedEventPreviewPage: React.FC = () => {
  const [searchParams] = useSearchParams()
  const eventToken = searchParams.get('eventToken')?.trim() ?? ''

  return <SharedEventPreview key={eventToken} eventToken={eventToken} />
}

function SharedEventPreview({
  eventToken
}: {
  eventToken: string
}): React.JSX.Element {
  const { t } = useI18n()
  const [selectedTimezone, setSelectedTimezone] = useState<string>(
    browserDefaultTimeZone
  )
  const { state, register } = useFetchSharedEvent(eventToken)

  const eventTitle = state.status === 'ready' ? state.event.title : undefined
  const title = eventTitle
    ? t('pageTitle.sharedEvent', { title: eventTitle })
    : t('error.cannotLoadEvent')
  useDocumentTitle(state.status === 'loading' ? undefined : title)

  if (state.status === 'loading') {
    return <Loading />
  }

  if (state.status !== 'ready') {
    const errorDetail =
      state.status === 'failed'
        ? getSanitizedHttpErrorMessage(state.error, t)
        : t('error.missingToken')
    return (
      <PreviewContainer>
        <PublicLoadError
          title={t('error.cannotLoadEvent')}
          detailMessage={errorDetail}
        />
      </PreviewContainer>
    )
  }

  const { event, tokenRight, refreshFailed } = state

  return (
    <PreviewContainer>
      <Box
        className="u-flex u-flex-items-center u-flex-justify-end"
        sx={{ gap: '8px' }}
      >
        <LanguageOutlinedIcon sx={{ color: 'text.secondary' }} />
        <TimezoneSelector
          value={selectedTimezone}
          onChange={setSelectedTimezone}
          referenceDate={new Date(event.start)}
        />
      </Box>

      <EventPreviewTitleRow
        event={event}
        isOwn={false}
        timezone={selectedTimezone}
        t={t}
        headingComponent="h1"
      />

      <EventPreviewDetails event={event} isOwn={false} isNotPrivate={true} />

      {refreshFailed && (
        <Alert severity="warning">{t('sharedEvent.error.refreshFailed')}</Alert>
      )}

      {tokenRight === 'ADD_ATTENDEE' && (
        <SharedEventRegistrationForm onRegister={register} />
      )}
    </PreviewContainer>
  )
}

export default SharedEventPreviewPage
