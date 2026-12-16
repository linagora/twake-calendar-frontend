import {
  getEffectiveColor,
  getBestColor,
  useSchemeBackground
} from '@common/components/Event/EventChip/EventChipUtils'
import Tooltip from '@common/components/Tooltip'
import type { CalendarEvent } from '@common/types/EventsTypes'
import {
  Box,
  CircularProgress,
  ListItem,
  ListItemButton,
  Typography,
  useTheme
} from '@linagora/twake-mui'
import type { JSX } from 'react'
import { useI18n } from 'twake-i18n'
import type { PickClock } from './pickDays'
import { PickEventPlace } from './PickEventPlace'
import { PickEventSchedule } from './PickEventSchedule'

export interface PickEventRowProps {
  event: CalendarEvent
  clock: PickClock
  /** True while this event is read after the choice */
  isReading: boolean
  onPick: () => void
}

const titleSx = {
  fontWeight: 500,
  overflowWrap: 'anywhere',
  display: '-webkit-box',
  WebkitLineClamp: 2,
  WebkitBoxOrient: 'vertical',
  overflow: 'hidden'
} as const

/**
 * One event to choose: a bar in the colour of its calendar (decorative), its
 * title on two lines at most (the whole text on hover and for a screen
 * reader), then its hours and its place. It reaches both edges of the page,
 * with a hover and a focus ring, and shows a small progress while it is read.
 * Used by PickDayGroup.
 */
export function PickEventRow({
  event,
  clock,
  isReading,
  onPick
}: PickEventRowProps): JSX.Element {
  const { t } = useI18n()
  const theme = useTheme()
  const background = useSchemeBackground('paper')
  const barColor = getBestColor(
    getEffectiveColor(theme, undefined, event.color),
    background
  )
  const title = event.title || t('event.untitled')
  return (
    <ListItem disablePadding>
      <ListItemButton
        onClick={onPick}
        sx={{ px: 3, py: 1.5, minHeight: 56, gap: 1.5, alignItems: 'stretch' }}
      >
        {/* style, not sx: the colour comes from the server and must not add rules */}
        <Box
          aria-hidden
          style={{ backgroundColor: barColor }}
          className="u-flex-shrink-0"
          sx={{ width: 4, borderRadius: 2 }}
        />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Tooltip title={title}>
            <Typography variant="body2" sx={titleSx}>
              {title}
            </Typography>
          </Tooltip>
          <PickEventSchedule event={event} clock={clock} />
          <PickEventPlace event={event} />
        </Box>
        {isReading && (
          <CircularProgress
            size={16}
            aria-label={t('peopleSearch.loading')}
            sx={{ alignSelf: 'center' }}
          />
        )}
      </ListItemButton>
    </ListItem>
  )
}
