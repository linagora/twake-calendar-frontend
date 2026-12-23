import type { FreeBusyStatus } from '@common/components/Attendees/useFreeBusy'
import type { User } from '@common/components/Attendees/types'
import { Box, Button, Typography } from '@linagora/twake-mui'
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome'
import React from 'react'
import { useI18n } from 'twake-i18n'
import { shortNames } from './meetingSlots'
import { joinNames } from './slotFormat'

type Translate = (key: string, options?: Record<string, unknown>) => string

const HIDDEN: FreeBusyStatus[] = ['unknown', 'contact']

const namesOf = (users: User[], lang: string): string =>
  joinNames(shortNames(users.map(u => u.displayName || u.email)), lang)

/**
 * What the form can say of the availability of the participants at the chosen
 * time, or null while it is still being read.
 */
function availability(
  users: User[],
  statuses: Record<string, FreeBusyStatus>,
  t: Translate,
  lang: string
): string | null {
  const states = users.map(u => statuses[u.email])
  if (states.some(s => s === undefined || s === 'loading')) return null
  const names = (wanted: (s: FreeBusyStatus) => boolean): string =>
    namesOf(
      users.filter((_, i) => wanted(states[i])),
      lang
    )
  const busy = states.filter(s => s === 'busy').length
  const hidden = states.filter(s => HIDDEN.includes(s)).length
  const readable = users.length - hidden
  const sentences = [
    busy > 0 && t('findSlot.status.busy', { names: names(s => s === 'busy') }),
    // Nobody readable: no « free for 0 », only that the calendars are hidden
    busy === 0 &&
      hidden > 0 &&
      readable > 0 &&
      t('findSlot.status.freeFor', { smart_count: readable }),
    hidden > 0 &&
      t('findSlot.status.hidden', { names: names(s => HIDDEN.includes(s)) })
  ].filter(Boolean)
  return sentences.length > 0 ? sentences.join(' ') : t('findSlot.everyoneFree')
}

/**
 * Under the participants of the event form: who is not available at the
 * chosen time, and the button that opens the search of a slot.
 * Used by EventFormFields.
 */
export const MeetingSlotEntry: React.FC<{
  users: User[]
  statuses: Record<string, FreeBusyStatus>
  slotChosen: boolean
  onOpen: () => void
  buttonRef: React.Ref<HTMLButtonElement>
}> = ({ users, statuses, slotChosen, onOpen, buttonRef }) => {
  const { t, lang } = useI18n()
  const line = availability(users, statuses, t, lang)
  return (
    <Box
      sx={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 1,
        // Padding, not margin: the field around zeroes the margin of what follows
        pt: 2
      }}
    >
      <Typography
        role="status"
        variant="body2"
        sx={{ flex: '1 1 220px', color: 'text.secondary' }}
      >
        {line}
      </Typography>
      <Button
        ref={buttonRef}
        variant="outlined"
        color="secondary"
        startIcon={<AutoAwesomeIcon />}
        onClick={onOpen}
      >
        {slotChosen ? t('findSlot.change') : t('findSlot.title')}
      </Button>
    </Box>
  )
}
