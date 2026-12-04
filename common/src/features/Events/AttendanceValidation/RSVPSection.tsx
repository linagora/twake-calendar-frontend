import type { JSX } from 'react'
import { PartStat } from '@common/features/User/models/attendee'
import { userData } from '@common/features/User/userDataTypes'
import { Box, Typography } from '@linagora/twake-mui'
import { Dispatch, SetStateAction } from 'react'
import { useI18n } from 'twake-i18n'
import { ContextualizedEvent } from '@common/types/EventsTypes'
import { RSVPButton } from './RSVPButton'

export interface CommonButtonProps {
  contextualizedEvent: ContextualizedEvent
  user: userData | undefined
  setAfterChoiceFunc: (
    func: ((type: 'solo' | 'all' | undefined) => void) | undefined
  ) => void
  setOpenEditModePopup: Dispatch<SetStateAction<string | null>>
  isLoading: boolean
  onLoadingChange: (loading: boolean, value?: PartStat) => void
  loadingValue: PartStat | null
}

interface RSVPSectionProps {
  isMobile: boolean
  isResource: boolean
  // Set when the answer shown is not the viewer's but this person's
  answeredForName?: string
  commonButtonProps: CommonButtonProps
}

export function RSVPSection({
  isMobile,
  isResource,
  answeredForName,
  commonButtonProps
}: RSVPSectionProps): JSX.Element {
  const { t } = useI18n()
  const question = ((): string => {
    if (isResource) return t('eventPreview.authorizeQuestion')
    if (answeredForName)
      return t('eventPreview.answerOfQuestion', { name: answeredForName })
    return t('eventPreview.attendingQuestion')
  })()
  return (
    <Box className="u-flex u-flex-row u-flex-items-center u-flex-wrap">
      {!isMobile && (
        <Typography variant="body2" className="u-mr-half">
          {question}
        </Typography>
      )}
      <Box className="u-flex u-mh-half u-flex-items-center" sx={{ gap: 1 }}>
        <RSVPButton rsvpValue="ACCEPTED" {...commonButtonProps} />
        <RSVPButton rsvpValue="DECLINED" {...commonButtonProps} />
        <RSVPButton rsvpValue="TENTATIVE" {...commonButtonProps} />
      </Box>
    </Box>
  )
}
