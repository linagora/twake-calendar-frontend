import {
  FieldWithLabel,
  useFieldLabelId
} from '@common/components/Event/components/FieldWithLabel'
import { useScreenSizeDetection } from '@common/useScreenSizeDetection'
import { useResponsiveInputSize } from '@common/hooks/useResponsiveInputSize'
import {
  Alert,
  Box,
  Button,
  Chip,
  InputAdornment,
  LinearProgress,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  type Theme
} from '@linagora/twake-mui'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import CloseIcon from '@mui/icons-material/Close'
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome'
import moment from 'moment-timezone'
import { createPortal } from 'react-dom'
import React, { useEffect, useMemo, useState } from 'react'
import { useI18n } from 'twake-i18n'
import {
  durationChoices,
  MESSAGE_MAX_LENGTH,
  shorterDuration,
  weekIndexOf,
  shortNames,
  isWholeWeek,
  sameAddress,
  type MeetingSlotsAnswer,
  type Period,
  type Person,
  type Rules,
  type Slot
} from './meetingSlots'
import {
  dayLabel,
  durationLabel,
  joinNames,
  periodDay,
  stripBlock,
  timeRange,
  weekdayName,
  weekLabel
} from './slotFormat'
import { useMeetingSlots, type MeetingSlotsInput } from './useMeetingSlots'

type Translate = (key: string, options?: Record<string, unknown>) => string
type NameOf = (ids: string[]) => string

export interface FindMeetingSlotProps {
  input: MeetingSlotsInput
  onUse: (start: string, end: string) => void
  onBack: () => void
  /** Takes the focus back when the view closes */
  returnFocusRef: React.RefObject<HTMLElement | null>
  /** The actions slot of the dialog, where Cancel and Use are drawn */
  actionsHost: HTMLElement | null
}

/**
 * The view that replaces the fields of the event form while the user looks
 * for a slot: duration, week, a sentence to refine the search, the slots the
 * harness found and the calendars of the day of the chosen one. The form
 * stays mounted under it, so going back loses nothing.
 * Used by EventFormFields.
 */
export const FindMeetingSlot: React.FC<FindMeetingSlotProps> = ({
  input,
  onUse,
  onBack,
  returnFocusRef,
  actionsHost
}) => {
  const search = useMeetingSlots(input)
  const [picked, setPicked] = useState<string | null>(null)
  useFocusHandoff(returnFocusRef)
  const nameOf = useNameOf(
    search.people,
    sameAddress(input.organizer.email, input.me.email)
  )

  const chosen = pickedSlot(search.answer, picked)
  const failed = search.status === 'failed' || search.status === 'rateLimited'
  const loading = search.status === 'loading'

  return (
    <Stack spacing={2}>
      <DurationAndWeek
        duration={search.rules.durationMinutes}
        weekIndex={search.weekIndex}
        weeks={search.weeks.map(w => w.start)}
        onDuration={search.setDuration}
        onWeek={search.setWeek}
      />
      <RefineField
        value={search.sentence}
        onChange={search.setSentence}
        onAsk={search.ask}
      />
      <NotUnderstood answer={search.answer} loading={loading} />
      <RuleTags
        rules={search.rules}
        period={search.period}
        weeks={search.weeks}
        people={search.people ?? []}
        onChange={search.change}
      />
      {failed ? (
        <Failure
          rateLimited={search.status === 'rateLimited'}
          onRetry={search.retry}
        />
      ) : (
        <Results
          answer={search.answer}
          people={search.people}
          rules={search.rules}
          weekIndex={search.weekIndex}
          loading={loading}
          chosen={chosen}
          timeZone={input.timezone}
          nameOf={nameOf}
          onPick={setPicked}
          onShorter={search.setDuration}
          onNextWeek={() => search.setWeek(1)}
        />
      )}
      {actionsHost &&
        createPortal(
          <Actions
            exact={Boolean(search.answer?.exact)}
            chosen={failed ? undefined : chosen}
            loading={loading}
            onBack={onBack}
            onUse={onUse}
          />,
          actionsHost
        )}
    </Stack>
  )
}

/**
 * The place of the actions of the search in the actions slot of the dialog
 * (or of the intent page): the view draws its buttons there.
 * Used by EventModal, EventUpdateModal.
 */
export const FinderActionsHost: React.FC<{
  hostRef: React.Ref<HTMLDivElement>
}> = ({ hostRef }) => {
  const { isTooSmall: isMobile } = useScreenSizeDetection()
  return (
    <Box
      ref={hostRef}
      sx={{
        display: 'flex',
        justifyContent: 'flex-end',
        gap: 1,
        width: '100%',
        px: isMobile ? 0 : 2
      }}
    />
  )
}

function pickedSlot(
  answer: MeetingSlotsAnswer | null,
  picked: string | null
): Slot | undefined {
  const slots = answer?.slots ?? []
  return slots.find(s => s.start === picked) ?? slots[0]
}

// The dialog puts the focus on its back arrow as the view opens; the view
// gives it back to the button that opened it as it closes
function useFocusHandoff(
  returnFocusRef: React.RefObject<HTMLElement | null>
): void {
  useEffect(() => {
    const target = returnFocusRef.current
    return (): void => target?.focus()
  }, [returnFocusRef])
}

// The short names of the people, « you » for the organizer, as a sentence list
function useNameOf(people: Person[] | null, organizerIsMe: boolean): NameOf {
  const { t, lang } = useI18n()
  return useMemo(() => {
    const all = people ?? []
    const short = shortNames(all.map(p => p.name))
    const byId = new Map(
      all.map((p, i) => [
        p.id,
        p.self && organizerIsMe ? t('findSlot.you') : short[i]
      ])
    )
    return (ids: string[]): string =>
      joinNames(
        ids.map(id => byId.get(id) ?? ''),
        lang
      )
  }, [people, organizerIsMe, t, lang])
}

const DurationAndWeek: React.FC<{
  duration: number
  weekIndex: 0 | 1
  weeks: string[]
  onDuration: (minutes: number) => void
  onWeek: (index: 0 | 1) => void
}> = ({ duration, weekIndex, weeks, onDuration, onWeek }) => {
  const { t } = useI18n()
  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
      <Box sx={{ flex: '1 1 210px' }}>
        <FieldWithLabel label={t('findSlot.duration')} isExpanded={false}>
          <DurationField value={duration} onChange={onDuration} />
        </FieldWithLabel>
      </Box>
      <Box sx={{ flex: '1 1 210px' }}>
        <FieldWithLabel label={t('findSlot.week')} isExpanded={false}>
          <WeekField value={weekIndex} weeks={weeks} onChange={onWeek} />
        </FieldWithLabel>
      </Box>
    </Box>
  )
}

const NotUnderstood: React.FC<{
  answer: MeetingSlotsAnswer | null
  loading: boolean
}> = ({ answer, loading }) => {
  const { t } = useI18n()
  if (!answer || answer.understood || loading) return null
  return (
    <Typography role="status" variant="body2" sx={{ color: 'error.main' }}>
      {t('findSlot.notUnderstood')}
    </Typography>
  )
}

const Actions: React.FC<{
  exact: boolean
  chosen: Slot | undefined
  loading: boolean
  onBack: () => void
  onUse: (start: string, end: string) => void
}> = ({ exact, chosen, loading, onBack, onUse }) => {
  const { t } = useI18n()
  return (
    <>
      <Button variant="outlined" color="secondary" onClick={onBack}>
        {t('common.cancel')}
      </Button>
      {chosen && (
        <Button
          variant="contained"
          disabled={loading}
          onClick={() => onUse(chosen.start, chosen.end)}
        >
          {exact ? t('findSlot.useSlot') : t('findSlot.useAnyway')}
        </Button>
      )}
    </>
  )
}

// What marks the chosen value besides its colour: a bold label and a ring
const chosenSx = {
  '&.Mui-selected': {
    fontWeight: 600,
    boxShadow: (theme: Theme): string =>
      `inset 0 0 0 2px ${theme.vars.palette.primary.main}`
  }
}

const DurationField: React.FC<{
  value: number
  onChange: (minutes: number) => void
}> = ({ value, onChange }) => {
  const { t } = useI18n()
  const labelId = useFieldLabelId()
  return (
    <ToggleButtonGroup
      aria-labelledby={labelId}
      value={value}
      exclusive
      fullWidth
      onChange={(_e, minutes: number | null) => {
        if (minutes !== null) onChange(minutes)
      }}
    >
      {durationChoices(value).map(minutes => (
        <ToggleButton
          key={minutes}
          value={minutes}
          sx={{ px: 1, whiteSpace: 'nowrap', ...chosenSx }}
        >
          {durationLabel(minutes, t)}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  )
}

const WeekField: React.FC<{
  value: 0 | 1
  weeks: string[]
  onChange: (index: 0 | 1) => void
}> = ({ value, weeks, onChange }) => {
  const { lang } = useI18n()
  const labelId = useFieldLabelId()
  const size = useResponsiveInputSize()
  return (
    <TextField
      select
      fullWidth
      size={size}
      value={value}
      onChange={e => onChange(e.target.value === '1' ? 1 : 0)}
      slotProps={{
        select: { native: true },
        htmlInput: { 'aria-labelledby': labelId }
      }}
    >
      {weeks.map((monday, index) => (
        <option key={monday} value={index}>
          {weekLabel(monday, lang)}
        </option>
      ))}
    </TextField>
  )
}

const RefineField: React.FC<{
  value: string
  onChange: (value: string) => void
  onAsk: () => void
}> = ({ value, onChange, onAsk }) => {
  const { t } = useI18n()
  const size = useResponsiveInputSize()
  const submit = (e: React.FormEvent): void => {
    e.preventDefault()
    onAsk()
  }
  return (
    <Box component="form" onSubmit={submit}>
      <TextField
        fullWidth
        size={size}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={t('findSlot.refinePlaceholder')}
        slotProps={{
          htmlInput: {
            'aria-label': t('findSlot.refineLabel'),
            maxLength: MESSAGE_MAX_LENGTH
          },
          input: {
            startAdornment: (
              <InputAdornment position="start">
                <AutoAwesomeIcon color="primary" fontSize="small" />
              </InputAdornment>
            ),
            endAdornment: (
              <InputAdornment position="end">
                <Button type="submit" size="small" variant="text">
                  {t('findSlot.refine')}
                </Button>
              </InputAdornment>
            )
          }
        }}
      />
    </Box>
  )
}

type Patch = { rules?: Rules; period?: Period }
type Tag = { key: string; label: string; without: Patch }

// A period that is not a whole week is a rule: removing it restores the week
function periodTag(
  period: Period,
  weeks: [Period, Period],
  t: Translate,
  lang: string
): Tag[] {
  if (isWholeWeek(period, weeks)) return []
  const label =
    period.start === period.end
      ? t('findSlot.rule.oneDay', { day: periodDay(period.start, lang) })
      : t('findSlot.rule.period', {
          from: periodDay(period.start, lang, false),
          to: periodDay(period.end, lang)
        })
  return [
    {
      key: 'period',
      label,
      without: { period: weeks[weekIndexOf(period, weeks)] }
    }
  ]
}

const isoWeekdayOf = (day: string): number => moment(day).isoWeekday()

function ruleTags(
  rules: Rules,
  people: Person[],
  t: Translate,
  lang: string
): Tag[] {
  const short = shortNames(people.map(p => p.name))
  const part = rules.dayPart
    ? [
        {
          key: 'dayPart',
          label: t(`findSlot.rule.${rules.dayPart}`),
          without: { rules: { ...rules, dayPart: null } }
        }
      ]
    : []
  // One tag per weekday: « pas vendredi » holds the Fridays of both weeks
  const weekdays = [...new Set(rules.excludedDays.map(isoWeekdayOf))]
  const days = weekdays.map(weekday => ({
    key: `day${weekday}`,
    label: t('findSlot.rule.noDay', {
      day: weekdayName(
        rules.excludedDays.find(d => isoWeekdayOf(d) === weekday) ?? '',
        lang
      )
    }),
    without: {
      rules: {
        ...rules,
        excludedDays: rules.excludedDays.filter(
          d => isoWeekdayOf(d) !== weekday
        )
      }
    }
  }))
  const optional = rules.optional.flatMap(id => {
    const index = people.findIndex(p => p.id === id)
    if (index < 0) return []
    return [
      {
        key: id,
        label: t('findSlot.rule.optional', { name: short[index] }),
        without: {
          rules: { ...rules, optional: rules.optional.filter(o => o !== id) }
        }
      }
    ]
  })
  return [...part, ...days, ...optional]
}

const RuleTags: React.FC<{
  rules: Rules
  period: Period
  weeks: [Period, Period]
  people: Person[]
  onChange: (patch: Patch) => void
}> = ({ rules, period, weeks, people, onChange }) => {
  const { t, lang } = useI18n()
  const tags = [
    ...periodTag(period, weeks, t, lang),
    ...ruleTags(rules, people, t, lang)
  ]
  if (tags.length === 0) return null
  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
      {tags.map(tag => (
        // One control: a click or Enter removes it. A delete icon would be a
        // second button inside the first, and a second stop of Tab.
        <Chip
          key={tag.key}
          aria-label={t('findSlot.remove', { rule: tag.label })}
          onClick={() => onChange(tag.without)}
          label={
            <Box
              component="span"
              sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}
            >
              {tag.label}
              <CloseIcon aria-hidden fontSize="inherit" />
            </Box>
          }
        />
      ))}
    </Box>
  )
}

const Failure: React.FC<{ rateLimited: boolean; onRetry: () => void }> = ({
  rateLimited,
  onRetry
}) => {
  const { t } = useI18n()
  return (
    <Alert
      severity="warning"
      action={
        <Button color="inherit" size="small" onClick={onRetry}>
          {t('error.retry')}
        </Button>
      }
    >
      {rateLimited ? t('findSlot.rateLimited') : t('findSlot.error')}
    </Alert>
  )
}

function headline(
  answer: MeetingSlotsAnswer,
  rules: Rules,
  hidden: string,
  t: Translate
): string {
  if (answer.exact && answer.slots.length > 0) {
    const best = t('findSlot.best', { smart_count: answer.slots.length })
    return hidden
      ? `${best}, ${t('findSlot.toConfirm', { names: hidden })}`
      : best
  }
  if (answer.slots.length === 0) return t('findSlot.noMatch')
  // « d'1 h », « d'1 h 30 », « d'8 h » but « de 30 min »: the French elision
  const minutes = rules.durationMinutes
  const elided = (minutes >= 60 && minutes < 120) || minutes === 480
  return t(elided ? 'findSlot.noCommonElided' : 'findSlot.noCommon', {
    duration: durationLabel(minutes, t)
  })
}

function chainedWho(
  chained: string[],
  total: number,
  nameOf: NameOf,
  t: Translate
): string {
  if (chained.length === total) return t('findSlot.slot.everybody')
  if (chained.length > 2) {
    return t('findSlot.slot.people', { smart_count: chained.length })
  }
  return nameOf(chained)
}

// Who is absent, when someone is
function absenceWhy(slot: Slot, nameOf: NameOf, t: Translate): string | null {
  if (slot.missing.length > 0) {
    return t('findSlot.slot.unavailable', {
      names: nameOf([...slot.missing, ...slot.optionalMissing])
    })
  }
  if (slot.optionalMissing.length === 0) return null
  return t('findSlot.slot.withoutOptional', {
    names: nameOf(slot.optionalMissing)
  })
}

function slotWhy(
  slot: Slot,
  total: number,
  nameOf: NameOf,
  t: Translate
): string {
  // A slot with unknown people always says so, next to who is absent
  const parts = [
    absenceWhy(slot, nameOf, t),
    slot.unknown.length > 0
      ? t('findSlot.toConfirm', { names: nameOf(slot.unknown) })
      : null
  ].filter(Boolean)
  if (parts.length > 0) return parts.join(', ')
  if (slot.chained.length === 0) return t('findSlot.slot.margin')
  return t('findSlot.slot.noBreak', {
    who: chainedWho(slot.chained, total, nameOf, t)
  })
}

const Results: React.FC<{
  answer: MeetingSlotsAnswer | null
  people: Person[] | null
  rules: Rules
  weekIndex: 0 | 1
  loading: boolean
  chosen: Slot | undefined
  timeZone: string
  nameOf: NameOf
  onPick: (start: string) => void
  onShorter: (minutes: number) => void
  onNextWeek: () => void
}> = ({
  answer,
  people,
  rules,
  weekIndex,
  loading,
  chosen,
  timeZone,
  nameOf,
  onPick,
  onShorter,
  onNextWeek
}) => {
  const { t } = useI18n()
  if (!answer || !people) {
    return <LinearProgress aria-label={t('findSlot.loading')} />
  }
  const hidden = people.filter(p => p.busy === null)
  const shorter = shorterDuration(rules.durationMinutes)
  const stuck = !answer.exact || answer.slots.length === 0
  return (
    <Stack spacing={1.5} aria-busy={loading}>
      {loading && <LinearProgress aria-label={t('findSlot.loading')} />}
      <Typography role="status" variant="subtitle1" sx={{ fontWeight: 600 }}>
        {headline(answer, rules, nameOf(hidden.map(p => p.id)), t)}
      </Typography>
      {answer.slots.map(slot => (
        <SlotCard
          key={slot.start}
          slot={slot}
          total={people.length}
          selected={slot === chosen}
          disabled={loading}
          timeZone={timeZone}
          nameOf={nameOf}
          onPick={onPick}
        />
      ))}
      {stuck && (
        <Exits
          shorter={shorter}
          weekIndex={weekIndex}
          onShorter={onShorter}
          onNextWeek={onNextWeek}
        />
      )}
      {chosen && (
        <DayStrip
          people={people}
          slot={chosen}
          timeZone={timeZone}
          nameOf={nameOf}
        />
      )}
    </Stack>
  )
}

const SlotCard: React.FC<{
  slot: Slot
  total: number
  selected: boolean
  disabled: boolean
  timeZone: string
  nameOf: NameOf
  onPick: (start: string) => void
}> = ({ slot, total, selected, disabled, timeZone, nameOf, onPick }) => {
  const { t, lang } = useI18n()
  const absent =
    slot.unknown.length + slot.missing.length + slot.optionalMissing.length
  return (
    <ToggleButton
      value={slot.start}
      selected={selected}
      disabled={disabled}
      onChange={() => onPick(slot.start)}
      sx={{
        justifyContent: 'space-between',
        textAlign: 'left',
        textTransform: 'none',
        position: 'relative',
        gap: 1.5,
        '&.Mui-selected': {
          borderColor: 'primary.main',
          boxShadow: (theme: Theme): string =>
            `inset 0 0 0 1px ${theme.vars.palette.primary.main}`,
          backgroundColor: (theme: Theme): string =>
            theme.alpha(theme.vars.palette.primary.main, 0.08)
        }
      }}
    >
      {selected && (
        // On the corner, so that the text keeps the same left edge
        <CheckCircleIcon
          color="primary"
          fontSize="small"
          sx={{
            position: 'absolute',
            top: -10,
            right: -10,
            borderRadius: '50%',
            bgcolor: 'background.paper'
          }}
        />
      )}
      <Box sx={{ flex: 1 }}>
        <Typography
          variant="subtitle1"
          component="div"
          sx={{ fontWeight: 600 }}
        >
          {t('findSlot.slot.when', {
            day: dayLabel(slot.start, lang, timeZone),
            range: timeRange(slot.start, slot.end, timeZone, t)
          })}
        </Typography>
        <Typography
          variant="body2"
          component="div"
          sx={{ color: 'text.secondary' }}
        >
          {slotWhy(slot, total, nameOf, t)}
        </Typography>
      </Box>
      <Typography
        sx={{
          fontWeight: 600
        }}
      >
        {t('findSlot.slot.count', { available: total - absent, total })}
      </Typography>
    </ToggleButton>
  )
}

const Exits: React.FC<{
  shorter: number | null
  weekIndex: 0 | 1
  onShorter: (minutes: number) => void
  onNextWeek: () => void
}> = ({ shorter, weekIndex, onShorter, onNextWeek }) => {
  const { t } = useI18n()
  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
      {shorter !== null && (
        <Button
          variant="outlined"
          color="secondary"
          onClick={() => onShorter(shorter)}
        >
          {t('findSlot.shorter', { duration: durationLabel(shorter, t) })}
        </Button>
      )}
      {weekIndex === 0 && (
        <Button variant="outlined" color="secondary" onClick={onNextWeek}>
          {t('findSlot.nextWeek')}
        </Button>
      )}
    </Box>
  )
}

const DayStrip: React.FC<{
  people: Person[]
  slot: Slot
  timeZone: string
  nameOf: NameOf
}> = ({ people, slot, timeZone, nameOf }) => {
  const { t, lang } = useI18n()
  const pick = stripBlock(slot, slot.start, timeZone)
  return (
    <Stack
      spacing={0.5}
      sx={{ p: 1.5, borderRadius: 1, bgcolor: 'action.hover' }}
    >
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          columnGap: 1
        }}
      >
        <Typography
          variant="body2"
          sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}
        >
          {dayLabel(slot.start, lang, timeZone)}
        </Typography>
        <Typography
          variant="body2"
          sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}
        >
          {t('findSlot.dayStrip')}
        </Typography>
      </Box>
      {people.map(person => (
        <Box
          key={person.id}
          sx={{ display: 'flex', alignItems: 'center', gap: 1 }}
        >
          <Typography
            variant="body2"
            noWrap
            sx={{
              flex: 'none',
              width: 56,
              '&::first-letter': { textTransform: 'uppercase' }
            }}
          >
            {nameOf([person.id])}
          </Typography>
          <Box
            sx={{
              position: 'relative',
              flex: 1,
              height: 14,
              borderRadius: 0.5,
              overflow: 'hidden',
              bgcolor: 'background.paper'
            }}
          >
            {person.busy === null ? (
              <Typography
                variant="caption"
                sx={{
                  position: 'absolute',
                  inset: 0,
                  pl: 1,
                  bgcolor: 'grey.300'
                }}
              >
                {t('findSlot.hidden')}
              </Typography>
            ) : (
              person.busy.map(range => {
                const block = stripBlock(range, slot.start, timeZone)
                return block && <Strip key={range.start} block={block} />
              })
            )}
            {pick && (
              <Strip
                block={pick}
                sx={{
                  border: 2,
                  borderColor: 'primary.main',
                  bgcolor: 'transparent'
                }}
              />
            )}
          </Box>
        </Box>
      ))}
    </Stack>
  )
}

const Strip: React.FC<{
  block: { left: number; width: number }
  sx?: object
}> = ({ block, sx }) => (
  <Box
    sx={{
      position: 'absolute',
      top: 0,
      bottom: 0,
      left: `${block.left}%`,
      width: `${block.width}%`,
      boxSizing: 'border-box',
      bgcolor: 'grey.500',
      ...sx
    }}
  />
)
