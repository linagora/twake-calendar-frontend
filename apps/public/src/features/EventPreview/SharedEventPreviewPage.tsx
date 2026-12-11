import { EventPreviewDetails } from '@/components/EventPreview/EventPreviewDetails'
import { PublicLoadError } from '@/components/PublicLoadError'
import { EventPreviewTitleRow } from '@common/components/EventPreview/EventPreviewTitleRow'
import { Loading } from '@common/components/Loading/Loading'
import { TimezoneSelector } from '@common/components/Timezone/TimezoneSelector'
import { useDocumentTitle } from '@common/hooks/useDocumentTitle'
import { browserDefaultTimeZone } from '@common/utils/timezone'
import { Box } from '@linagora/twake-mui'
import LanguageOutlinedIcon from '@mui/icons-material/LanguageOutlined'
import React, { useState } from 'react'
import { useSearchParams } from 'react-router'
import { useI18n } from 'twake-i18n'
import { PreviewContainer } from './components/EventPreviewShared'
import { SharedEventRegistrationForm } from './components/SharedEventRegistrationForm'
import { useFetchSharedEvent } from './hooks/useFetchSharedEvent'
import { addAttendeeToSharedEvent } from './SharedEventDao'

export const SharedEventPreviewPage: React.FC = () => {
  const { t } = useI18n()
  const [searchParams] = useSearchParams()
  const eventToken = searchParams.get('eventToken')
  const [selectedTimezone, setSelectedTimezone] = useState<string>(
    browserDefaultTimeZone
  )

  const {
    event,
    tokenRight,
    loading,
    error,
    errorDetail,
    refetch,
    appendAttendeeLocally
  } = useFetchSharedEvent(eventToken)

  useDocumentTitle(
    event?.title
      ? t('pageTitle.sharedEvent', { title: event.title })
      : !loading
        ? t('error.cannotLoadEvent')
        : undefined
  )

  const handleRegister = async (mailAddress: string): Promise<void> => {
    const token = eventToken?.trim()
    if (!token) return
    await addAttendeeToSharedEvent(token, mailAddress)
    const refreshed = await refetch()
    if (!refreshed) {
      appendAttendeeLocally(mailAddress)
    }
  }

  if (loading) {
    return <Loading />
  }

  if (error || !event) {
    return (
      <PreviewContainer>
        <PublicLoadError
          title={t('error.cannotLoadEvent')}
          detailMessage={errorDetail}
        />
      </PreviewContainer>
    )
  }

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

      {tokenRight === 'ADD_ATTENDEE' && (
        <SharedEventRegistrationForm onRegister={handleRegister} />
      )}
    </PreviewContainer>
  )
}

export default SharedEventPreviewPage
