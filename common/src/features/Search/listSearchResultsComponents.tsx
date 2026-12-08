import { Box, Typography, useTheme } from '@linagora/twake-mui'
import React from 'react'
import { RenderTime } from './searchResultsComponents'

interface DayIndicatorProps {
  isFirstRow: boolean
  isToday: boolean
  dayNum: string
  dayName: string
  isMobile?: boolean
}

export const RenderDayIndicator: React.FC<DayIndicatorProps> = ({
  isFirstRow,
  isToday,
  dayNum,
  dayName,
  isMobile
}) => {
  const theme = useTheme()

  if (!isFirstRow) {
    return (
      <Box
        className="u-flex-shrink-0"
        sx={{ width: isMobile ? '60px' : '80px' }}
      />
    )
  }

  return (
    <Box
      className="u-flex u-flex-items-center u-flex-shrink-0"
      sx={{
        width: isMobile ? '60px' : '80px',
        gap: 1
      }}
    >
      <Box
        className="u-flex u-flex-items-center"
        sx={{
          gap: isMobile ? 0 : 1,
          flexDirection: isMobile ? 'column' : 'row'
        }}
      >
        {isToday ? (
          <Box
            className="u-w-2 u-h-2 u-flex u-flex-items-center u-flex-justify-center u-flex-shrink-0"
            sx={{
              borderRadius: '50%',
              bgcolor: 'primary.main',
              color: 'primary.contrastText',
              fontSize: '22px'
            }}
          >
            {dayNum}
          </Box>
        ) : (
          <Typography
            className="u-miw-2 u-ta-center"
            sx={{
              fontSize: '22px',
              color: `rgb(${theme.vars.palette.text.primaryChannel})`
            }}
          >
            {dayNum}
          </Typography>
        )}
        <Typography
          sx={{
            fontSize: '14px',
            color: theme.alpha(theme.vars.palette.text.primary, 0.48),
            textTransform: 'uppercase'
          }}
        >
          {dayName}
        </Typography>
      </Box>
    </Box>
  )
}

interface ListEventTimeProps {
  allDay: boolean
  startDate: Date
  endDate: Date
  timeZone: string
  t: (key: string) => string
  isStart?: boolean
  isEnd?: boolean
  styles?: React.CSSProperties
}

export const RenderListEventTime: React.FC<ListEventTimeProps> = ({
  allDay,
  startDate,
  endDate,
  timeZone,
  t,
  isStart = true,
  isEnd = true,
  styles
}) => {
  const timeOpts: Intl.DateTimeFormatOptions = {
    hour: '2-digit',
    minute: '2-digit',
    timeZone
  }

  const isSingleDay = isStart && isEnd
  const showNormalTime = isSingleDay && !allDay

  if (showNormalTime) {
    return (
      <Box className="u-flex-shrink-0" sx={{ width: '120px' }}>
        <RenderTime
          startDate={startDate}
          endDate={endDate}
          allDay={false}
          t={t}
          timeZone={timeZone}
          styles={styles}
        />
      </Box>
    )
  }

  const isMultiDayStart = !allDay && isStart && !isEnd
  const isMultiDayEnd = !allDay && !isStart && isEnd

  let timeText = t('event.form.allDay')
  if (isMultiDayStart) {
    timeText = startDate.toLocaleTimeString(t('locale'), timeOpts)
  } else if (isMultiDayEnd) {
    timeText = `${t('event.list.until')} ${endDate.toLocaleTimeString(t('locale'), timeOpts)}`
  }

  return (
    <Typography
      sx={{
        fontSize: '16px',
        fontWeight: 400,
        width: '120px',
        flexShrink: 0
      }}
      style={styles}
    >
      {timeText}
    </Typography>
  )
}
