import { RepetitionObject } from '@common/types/Repetition'
import React from 'react'
import { DateTimeSummary } from '@common/components/Event/components/DateTimeSummary'
import { FieldWithLabel } from '@common/components/Event/components/FieldWithLabel'
import RepeatEvent from '@common/components/Event/EventRepeat'

interface DateTimeSummarySectionProps {
  startDate: string
  startTime: string
  endDate: string
  endTime: string
  allday: boolean
  timezone: string
  repetition: RepetitionObject
  hasEndDateChanged: boolean
  onExpand: () => void
}

export const DateTimeSummarySection: React.FC<DateTimeSummarySectionProps> = ({
  startDate,
  startTime,
  endDate,
  endTime,
  allday,
  timezone,
  repetition,
  hasEndDateChanged,
  onExpand
}) => {
  const isMultiDay = startDate !== endDate
  const showEndDate = allday || hasEndDateChanged || isMultiDay

  return (
    <DateTimeSummary
      startDate={startDate}
      startTime={startTime}
      endDate={endDate}
      endTime={endTime}
      allday={allday}
      timezone={timezone}
      repetition={repetition}
      showEndDate={showEndDate}
      onClick={onExpand}
    />
  )
}

interface DateTimeRepeatPanelProps {
  repetition: RepetitionObject
  setRepetition: (value: RepetitionObject) => void
  start: string
  typeOfAction?: 'solo' | 'all'
  showMore: boolean
  stackFields: boolean
}

export const DateTimeRepeatPanel: React.FC<DateTimeRepeatPanelProps> = ({
  repetition,
  setRepetition,
  start,
  typeOfAction,
  showMore,
  stackFields
}) => {
  return (
    <FieldWithLabel label="" isExpanded={showMore && !stackFields}>
      <RepeatEvent
        repetition={repetition}
        eventStart={start}
        setRepetition={setRepetition}
        isOwn={typeOfAction !== 'solo'}
        stackFields={stackFields}
      />
    </FieldWithLabel>
  )
}
