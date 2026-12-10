import { useScreenSizeDetection } from '@common/useScreenSizeDetection'
import { Box } from '@linagora/twake-mui'
import { TwakeLocalizationProvider } from '@common/components/DateTimePicker'
import dayjs from 'dayjs'
import customParseFormat from 'dayjs/plugin/customParseFormat'
import React, { useMemo } from 'react'
import { useI18n } from 'twake-i18n'
import {
  DateTimeErrors,
  DateTimeWarnings,
  ValidationResult
} from '@common/components/Event/utils/formValidation'
import { DateTimeError } from './DateTimeError'
import { DateTimeLayoutContent } from './DateTimeLayoutContent'
import { useInvalidTimeInput } from './InvalidTimeInputContext'
import { useDateTimeHandlers } from './useDateTimeHandlers'
import { useDateTimeLayout } from './useDateTimeLayout'
import { useDisplayFlags } from './useDisplayFlags'

dayjs.extend(customParseFormat)

export interface DateTimeFieldsProps {
  startDate: string
  startTime: string
  endDate: string
  endTime: string
  allday: boolean
  showMore: boolean
  stackFields?: boolean
  hasEndDateChanged: boolean
  showEndDate: boolean
  onToggleEndDate: () => void
  validation: ValidationResult
  onStartDateChange: (date: string) => void
  onStartTimeChange: (time: string) => void
  onEndDateChange: (date: string, time?: string) => void
  onEndTimeChange: (time: string) => void
}

/**
 * DateTimeFields component - orchestrates date/time layout variants.
 * Handles state, duration-preserving event handlers, and selects the
 * appropriate layout sub-component based on the current mode.
 */
export const DateTimeFields: React.FC<DateTimeFieldsProps> = ({
  startDate,
  startTime,
  endDate,
  endTime,
  allday,
  showMore,
  stackFields,
  hasEndDateChanged,
  showEndDate,
  validation,
  onStartDateChange,
  onStartTimeChange,
  onEndDateChange,
  onEndTimeChange
}) => {
  const { t, lang } = useI18n()
  const { isTooSmall: isMobile } = useScreenSizeDetection()
  const { hasInvalidTimeInput } = useInvalidTimeInput()

  const {
    spansMultipleDays,
    shouldShowFullFieldsInNormal,
    showSingleDateField,
    shouldShowTimeFields
  } = useDisplayFlags({
    allday,
    hasEndDateChanged,
    startDate,
    endDate,
    showEndDate,
    isExpanded: showMore
  })

  const startDateLabel = showSingleDateField
    ? t('dateTimeFields.date')
    : t('dateTimeFields.startDate')

  const layoutMode = useDateTimeLayout({
    hasEndDateChanged,
    allday,
    spansMultipleDays,
    showMore,
    showEndDate
  })

  const {
    handleStartDateChange,
    handleStartTimeChange,
    handleEndDateChange,
    handleEndTimeChange
  } = useDateTimeHandlers({
    startDate,
    startTime,
    endDate,
    endTime,
    allday,
    onStartDateChange,
    onStartTimeChange,
    onEndDateChange,
    onEndTimeChange
  })

  const startDateValue = useMemo(
    () => toDayjs(startDate, undefined, lang),
    [startDate, lang]
  )
  const startTimeValue = useMemo(
    () => toDayjs(startTime, 'HH:mm', lang),
    [startTime, lang]
  )
  const endDateValue = useMemo(
    () => toDayjs(endDate, undefined, lang),
    [endDate, lang]
  )
  const endTimeValue = useMemo(
    () => toDayjs(endTime, 'HH:mm', lang),
    [endTime, lang]
  )

  const layoutErrors = useMemo(() => getLayoutErrors(validation), [validation])

  const showFullField = showMore || shouldShowFullFieldsInNormal

  return (
    <TwakeLocalizationProvider key={lang}>
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          '& .MuiFormControl-root': { margin: 0 },
          // The full fields: space between the start and the end rows
          ...(showFullField && {
            '& > .MuiBox-root:first-of-type': { marginBottom: '8px' }
          })
        }}
      >
        <DateTimeLayoutContent
          layoutMode={layoutMode}
          startDateValue={startDateValue}
          startTimeValue={startTimeValue}
          endDateValue={endDateValue}
          endTimeValue={endTimeValue}
          errors={layoutErrors}
          isMobile={stackFields ?? isMobile}
          preferFullDateWidth={isMobile && stackFields === false}
          allday={allday}
          startDateLabel={startDateLabel}
          shouldShowTimeFields={shouldShowTimeFields}
          onStartDateChange={handleStartDateChange}
          onStartTimeChange={handleStartTimeChange}
          onEndDateChange={handleEndDateChange}
          onEndTimeChange={handleEndTimeChange}
        />
        <DateTimeError
          message={
            hasInvalidTimeInput
              ? 'event.validation.invalidTimeFormat'
              : displayError(validation)
          }
          warning={!hasInvalidTimeInput && displayAsWarning(validation)}
        />
      </Box>
    </TwakeLocalizationProvider>
  )
}

function displayAsWarning(validation: ValidationResult): boolean | undefined {
  const hasError =
    getSafe(validation, 'errors', 'date', 'start') ||
    getSafe(validation, 'errors', 'date', 'end') ||
    getSafe(validation, 'errors', 'time', 'start') ||
    getSafe(validation, 'errors', 'time', 'end')
  if (hasError) {
    return false
  }
  return (
    !!getSafe(validation, 'warnings', 'date', 'start') ||
    !!getSafe(validation, 'warnings', 'date', 'end')
  )
}

function displayError(validation: {
  errors: DateTimeErrors
  warnings: DateTimeWarnings
}): string {
  return (
    getSafe(validation, 'errors', 'date', 'start') ||
    getSafe(validation, 'errors', 'time', 'end') ||
    getSafe(validation, 'errors', 'date', 'end') ||
    getSafe(validation, 'errors', 'time', 'start') ||
    getSafe(validation, 'warnings', 'date', 'start') ||
    getSafe(validation, 'warnings', 'date', 'end')
  )
}

function toDayjs(
  value: string,
  format?: string,
  lang?: string
): dayjs.Dayjs | null {
  if (!value) return null
  const d = format ? dayjs(value, format) : dayjs(value)
  return lang ? d.locale(lang) : d
}

function getLayoutErrors(validation: ValidationResult): {
  date: { start: string; end: string }
  time: { start: string; end: string }
} {
  return {
    date: {
      start:
        getSafe(validation, 'errors', 'date', 'start') ||
        getSafe(validation, 'warnings', 'date', 'start'),
      end:
        getSafe(validation, 'errors', 'date', 'end') ||
        getSafe(validation, 'warnings', 'date', 'end')
    },
    time: {
      start: getSafe(validation, 'errors', 'time', 'start'),
      end: getSafe(validation, 'errors', 'time', 'end')
    }
  }
}

function getSafe(obj: unknown, ...keys: string[]): string {
  let curr: unknown = obj
  for (const key of keys) {
    if (curr && typeof curr === 'object') {
      curr = (curr as Record<string, unknown>)[key]
    } else {
      return ''
    }
  }
  return typeof curr === 'string' ? curr : ''
}
