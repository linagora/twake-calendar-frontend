import { EventErrorHandler } from '@common/components/Error/EventErrorHandler'
import { Calendar } from '@common/types/CalendarTypes'
import { EventDisplayInfo } from '@fullcalendar/react'
import {
  Theme,
  alpha,
  decomposeColor,
  getContrastRatio,
  getLuminance,
  hslToRgb,
  lighten,
  useColorScheme,
  useTheme
} from '@linagora/twake-mui'
import { getAccessiblePair } from '@common/utils/getAccessiblePair'
import { defaultColors } from '@common/utils/defaultColors'
import CancelIcon from '@mui/icons-material/Cancel'
import HelpOutlineOutlinedIcon from '@mui/icons-material/HelpOutlineOutlined'
import LockOutlinedIcon from '@mui/icons-material/LockOutlined'
import moment from 'moment'
import React, { useLayoutEffect, useState } from 'react'
import { EVENT_DURATION } from './EventChip'

const COMPACT_WIDTH_THRESHOLD = 100
const MIN_UI_CONTRAST = 3
// Saturation given to a pale color darkened for a light background: below it
// the darkened pastels all look the same gray-brown
const MIN_DARKENED_SATURATION = 55

export interface EventChipProps {
  arg: EventDisplayInfo
  calendars?: Record<string, Calendar>
  tempcalendars?: Record<string, Calendar>
  errorHandler: EventErrorHandler
}
export interface IconDisplayConfig {
  declined: boolean
  tentative: boolean
  needAction: boolean
  private: boolean
}
export function getEventDuration(event: EventDisplayInfo['event']): number {
  return moment(event._instance?.range.end).diff(
    moment(event._instance?.range.start),
    'minutes'
  )
}

// The color, not the CSS variable, of a background of the active color scheme:
// getBestColor needs it to measure the contrast
export function useSchemeBackground(key: 'default' | 'paper'): string {
  const theme = useTheme()
  const { mode, systemMode } = useColorScheme()
  const resolvedMode = (mode === 'system' ? systemMode : mode) ?? 'light'
  return theme.colorSchemes[resolvedMode]?.palette.background[key] ?? '#fff'
}

export function getBestColor(
  colors: { light: string; dark: string },
  background = '#fff'
): string {
  if (!colors?.light || !colors?.dark) return colors?.light ?? colors?.dark
  try {
    if (getLuminance(background) < 0.5) {
      return lightenToContrast(pickBestColor(colors, background), background)
    }
    // The dark pair of a pale custom color is darkened so much that every
    // pastel turns the same gray-brown: darken the color itself instead,
    // keeping its hue, just enough to be readable. The default colors keep
    // their hand-picked dark pair
    if (
      !isDefaultColor(colors) &&
      getContrastRatio(colors.light, background) < MIN_UI_CONTRAST
    ) {
      return darkenToContrast(colors.light, background)
    }
    return pickBestColor(colors, background)
  } catch {
    return colors.light
  }
}

function pickBestColor(
  colors: { light: string; dark: string },
  background: string
): string {
  // getAccessiblePair falls back to white or black when it finds no tinted
  // pair: keep the calendar's hue rather than a colorless variant. The pair of
  // a very light color is a darkened gray-ish tint that looks colorless too:
  // on a light background, where nothing darkens the color afterwards, keep
  // the hue only when it stays readable
  if (isColorless(colors.dark) !== isColorless(colors.light)) {
    const hued = isColorless(colors.dark) ? colors.light : colors.dark
    if (
      getLuminance(background) < 0.5 ||
      getContrastRatio(hued, background) >= MIN_UI_CONTRAST
    ) {
      return hued
    }
  }
  const contrastToDark = getContrastRatio(colors.dark, background)
  const contrastToLight = getContrastRatio(colors.light, background)
  return contrastToDark > contrastToLight ? colors.dark : colors.light
}

// On a dark background, lighten the color until it reaches the 3:1 contrast
// that WCAG asks of UI components, keeping its hue
function lightenToContrast(color: string, background: string): string {
  let lightened = color
  for (
    let coefficient = 0.1;
    getContrastRatio(lightened, background) < MIN_UI_CONTRAST &&
    coefficient < 1;
    coefficient += 0.1
  ) {
    lightened = lighten(color, coefficient)
  }
  return lightened
}

// On a light background, lower the lightness of the color until it reaches the
// 3:1 contrast that WCAG asks of UI components, keeping its hue and giving it
// enough saturation to stay recognizable
function darkenToContrast(color: string, background: string): string {
  const [hue, saturation, lightness] = toHsl(color)
  const tinted = isColorless(color)
    ? saturation
    : Math.max(saturation, MIN_DARKENED_SATURATION)
  let darkened = color
  for (
    let level = Math.round(lightness);
    level >= 0 && getContrastRatio(darkened, background) < MIN_UI_CONTRAST;
    level--
  ) {
    darkened = hslToRgb(
      `hsl(${Math.round(hue)}, ${Math.round(tinted)}%, ${level}%)`
    )
  }
  return darkened
}

function toHsl(color: string): [number, number, number] {
  const [r, g, b] = decomposeColor(color).values.map(value => value / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const lightness = (max + min) / 2
  if (max === min) return [0, 0, lightness * 100]
  const delta = max - min
  const saturation =
    lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min)
  let hue: number
  if (max === r) hue = (g - b) / delta + (g < b ? 6 : 0)
  else if (max === g) hue = (b - r) / delta + 2
  else hue = (r - g) / delta + 4
  return [hue * 60, saturation * 100, lightness * 100]
}

function isDefaultColor(colors: { light: string; dark: string }): boolean {
  return defaultColors.some(
    color =>
      color.light.toLowerCase() === colors.light.toLowerCase() &&
      color.dark.toLowerCase() === colors.dark.toLowerCase()
  )
}

function isColorless(color: string): boolean {
  const [r, g, b] = decomposeColor(color).values
  return Math.max(r, g, b) - Math.min(r, g, b) < 16
}

export function getEventTimes(
  event: EventDisplayInfo['event'],
  timeZone: string
): {
  startTime: string
  endTime: string | null
} {
  // FullCalendar drops an end that is not after the start (DTEND before
  // DTSTART, accepted by the server): such events show their start only
  const hasEnd = !!event.end && !!event.start && event.end > event.start
  return {
    startTime: moment.tz(event.start, timeZone).format('HH:mm'),
    endTime: hasEnd ? moment.tz(event.end, timeZone).format('HH:mm') : null
  }
}
export function getEffectiveColor(
  theme: Theme,
  calendar?: Calendar,
  eventColors?: Record<string, string> | string,
  bookingLinkColor?: string
): { light: string; dark: string } {
  if (bookingLinkColor) {
    return {
      light: bookingLinkColor,
      dark: getAccessiblePair(bookingLinkColor, theme)
    }
  }

  if (eventColors) {
    if (typeof eventColors === 'string') {
      return { light: eventColors, dark: getAccessiblePair(eventColors, theme) }
    }
    if (eventColors.light || eventColors.dark) {
      const light = eventColors.light || eventColors.dark || '#fff'
      return {
        light,
        dark: eventColors.dark || getAccessiblePair(light, theme)
      }
    }
    // If it's a record with other keys (like booking color), take the first string value
    const values = Object.values(eventColors).filter(v => typeof v === 'string')
    if (values.length > 0) {
      return { light: values[0], dark: getAccessiblePair(values[0], theme) }
    }
  }

  return (
    (calendar?.color as { light: string; dark: string }) ?? {
      light: '#fff',
      dark: '#000'
    }
  )
}

export function getTitleStyle(
  bestColor: string,
  partstat?: string,
  effectiveColor?: { light: string; dark: string },
  isPrivate?: boolean
): React.CSSProperties {
  const baseStyle: React.CSSProperties = {
    fontWeight: '500',
    fontStyle: 'Medium',
    fontSize: '12px',
    lineHeight: '16px',
    letterSpacing: '0.5px',
    verticalAlign: 'middle',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    color: bestColor
  }

  switch (partstat) {
    case 'DECLINED':
      return { ...baseStyle, textDecoration: 'line-through' }
    case 'TENTATIVE':
      return baseStyle
    case 'ACCEPTED':
      return { ...baseStyle, color: effectiveColor?.dark }
    case 'NEEDS-ACTION':
      return baseStyle
    default:
      if (isPrivate) {
        return { ...baseStyle, color: effectiveColor?.dark }
      }
      return baseStyle
  }
}

function getEventVariant(
  duration: number
): 'short' | 'medium' | 'long' | 'extraLong' {
  if (duration <= EVENT_DURATION.SHORT) return 'short'
  if (duration <= EVENT_DURATION.MEDIUM) return 'medium'
  if (duration <= EVENT_DURATION.LONG) return 'long'
  return 'extraLong'
}

function getCardVariantStyle(
  variant: string,
  baseColor: string
): React.CSSProperties {
  const shared: React.CSSProperties = {
    width: '100%',
    height: '100%',
    borderRadius: '8px',
    boxShadow: 'none',
    border: `1px solid ${baseColor}`,
    color: baseColor,
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'flex-start',
    cursor: 'pointer'
  }

  switch (variant) {
    case 'short':
      return { ...shared, padding: '0px 6px', justifyContent: 'center' }
    case 'medium':
      return { ...shared, padding: '4px 6px', justifyContent: 'center' }
    default:
      return {
        ...shared,
        padding: '4px 6px'
      }
  }
}

export function getCardStyle(
  bestColor: string,
  eventLength: number,
  partstat?: string,
  effectiveColor?: { light: string; dark: string },
  isPrivate?: boolean
): React.CSSProperties {
  const baseStyle: React.CSSProperties = getCardVariantStyle(
    getEventVariant(eventLength),
    bestColor
  )

  switch (partstat) {
    case 'DECLINED':
      return baseStyle
    case 'TENTATIVE':
      return {
        ...baseStyle,
        border: '1px dashed'
      }
    case 'NEEDS-ACTION':
      return {
        ...baseStyle,
        backgroundColor: '#fff'
      }
    case 'ACCEPTED':
      return {
        ...baseStyle,
        backgroundColor: effectiveColor?.light,
        color: effectiveColor?.dark,
        border: '1px solid white'
      }
    case 'BOOKING':
      return {
        ...baseStyle,
        backgroundColor: alpha(bestColor, 0.1),
        border: '1px solid white',
        padding: '0px',
        borderRadius: '4px'
      }
    default:
      if (isPrivate) {
        return {
          ...baseStyle,
          backgroundColor: effectiveColor?.light,
          color: effectiveColor?.dark,
          border: '1px solid white'
        }
      }
      return baseStyle
  }
}

export function DisplayedIcons(
  IconDisplayed: IconDisplayConfig,
  iconColor?: string
): React.ReactNode {
  if (!Object.values(IconDisplayed).find(b => b === true)) return
  const iconStyle: React.CSSProperties = {
    fontSize: '15px',
    color: iconColor || 'inherit',
    marginRight: 2
  }
  return (
    <span
      className="event-chip-icons"
      style={{
        display: 'inline-flex',
        flexDirection: 'row',
        gap: '1px',
        color: iconColor || 'inherit',
        margin: 0,
        marginRight: '4px',
        fontWeight: 'inherit',
        lineHeight: 'inherit',
        letterSpacing: 'inherit'
      }}
    >
      {IconDisplayed.needAction && (
        <HelpOutlineOutlinedIcon style={iconStyle} />
      )}
      {IconDisplayed.declined && <CancelIcon style={iconStyle} />}
      {IconDisplayed.tentative && <HelpOutlineOutlinedIcon style={iconStyle} />}
      {IconDisplayed.private && <LockOutlinedIcon style={iconStyle} />}
    </span>
  )
}

export function useCompactMode(
  cardRef: React.RefObject<HTMLDivElement | null>
): boolean {
  const [showCompact, setShowCompact] = useState(false)

  useLayoutEffect(() => {
    if (!cardRef.current) return

    const checkWidth = (): void => {
      const width = cardRef.current?.offsetWidth ?? 0
      const newCompact = width < COMPACT_WIDTH_THRESHOLD

      setShowCompact(prev => (prev !== newCompact ? newCompact : prev))
    }

    checkWidth()

    const resizeObserver = new ResizeObserver(() => {
      requestAnimationFrame(checkWidth)
    })

    resizeObserver.observe(cardRef.current)

    return (): void => resizeObserver.disconnect()
  }, [cardRef])

  return showCompact
}
