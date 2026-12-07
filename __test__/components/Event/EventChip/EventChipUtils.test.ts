/**
 * @vitest-environment jsdom
 */

import {
  getBestColor,
  getEffectiveColor
} from '@common/components/Event/EventChip/EventChipUtils'
import {
  createTheme,
  darken,
  decomposeColor,
  getContrastRatio
} from '@mui/material/styles'
import { Calendar } from '@common/types/CalendarTypes'
import { getAccessiblePair } from '@common/utils/getAccessiblePair'
import { MIN_TEXT_CONTRAST } from '@common/utils/colorContrast'

vi.mock('@common/utils/getAccessiblePair', () => ({
  getAccessiblePair: vi.fn((color: string) =>
    color === '#000000' ? '#ffffff' : '#000000'
  )
}))

vi.mock('@injected/components/Attendees/AttendeeActions', () => ({
  AttendeeActions: () => null
}))

vi.mock('@common/components/Event/EventChip/EventChip', () => ({
  EVENT_DURATION: {
    SHORT: 15,
    MEDIUM: 30,
    LONG: 60
  }
}))

describe('getEffectiveColor', () => {
  const theme = createTheme()

  afterEach(() => {
    vi.clearAllMocks()
  })

  it('should apply correct color for event created from booking', () => {
    const bookingLinkColor = '#ff0000'
    const calendar = {
      color: { light: '#00ff00', dark: '#000000' }
    } as unknown as Calendar

    const result = getEffectiveColor(
      theme,
      calendar,
      undefined,
      bookingLinkColor
    )

    expect(result.light).toBe('#ff0000')
    expect(getAccessiblePair).toHaveBeenCalledWith('#ff0000', theme)
  })

  it('should fall back to calendar color if no booking link color or event colors are provided', () => {
    const calendar = {
      color: { light: '#00ff00', dark: '#000000' }
    } as unknown as Calendar

    const result = getEffectiveColor(theme, calendar)

    expect(result.light).toBe('#00ff00')
    expect(result.dark).toBe('#000000')
    expect(getAccessiblePair).not.toHaveBeenCalled()
  })
})

describe('getBestColor', () => {
  it('darkens a pale custom color keeping its hue on a light background', () => {
    // Its dark pair is a near gray: the color itself is darkened instead
    const colors = { light: '#e1d0bf', dark: '#5a534c' }

    const best = getBestColor(colors, '#fff')

    expect(best).not.toBe('#5a534c')
    expect(getContrastRatio(best, '#fff')).toBeGreaterThanOrEqual(3)
    expect(hueOf(best)).toBeCloseTo(hueOf(colors.light), -1)
  })

  it('keeps pale custom colors of different hues distinguishable', () => {
    const pastels = ['#F5CFD0', '#E8E4F8', '#D0ECDA', '#FFF3B0', '#C8E6FF']

    const results = pastels.map(light =>
      getBestColor({ light, dark: darken(light, 0.6) }, '#fff')
    )

    results.forEach((best, index) => {
      expect(getContrastRatio(best, '#fff')).toBeGreaterThanOrEqual(3)
      expect(hueOf(best)).toBeCloseTo(hueOf(pastels[index]), -1)
      expect(decomposeColor(best).values.slice(0, 3)).not.toEqual(
        decomposeColor(darken(pastels[index], 0.6)).values.slice(0, 3)
      )
    })
  })

  it('reaches the text contrast when asked for a title color', () => {
    const colors = { light: '#e1d0bf', dark: '#5a534c' }

    const text = getBestColor(colors, '#fff', MIN_TEXT_CONTRAST)

    expect(getContrastRatio(text, '#fff')).toBeGreaterThanOrEqual(4.5)
    expect(hueOf(text)).toBeCloseTo(hueOf(colors.light), -1)
  })

  it('lightens the color to the text contrast on a dark background', () => {
    const colors = { light: '#0654b1', dark: '#e6eefa' }

    const text = getBestColor(colors, '#121212', MIN_TEXT_CONTRAST)

    expect(getContrastRatio(text, '#121212')).toBeGreaterThanOrEqual(4.5)
  })

  it('does not tint a pale gray', () => {
    const best = getBestColor({ light: '#e0e0e0', dark: '#595959' }, '#fff')

    const [r, g, b] = decomposeColor(best).values
    expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThan(16)
    expect(getContrastRatio(best, '#fff')).toBeGreaterThanOrEqual(3)
  })

  it('keeps the hand-picked dark pair of a default color', () => {
    expect(getBestColor({ light: '#E8E4F8', dark: '#6B4ECC' }, '#fff')).toBe(
      '#6B4ECC'
    )
  })

  it('keeps the hue over a colorless fallback when it is readable', () => {
    const colors = { light: '#0654b1', dark: '#ffffff' }

    expect(getBestColor(colors, '#fff')).toBe('#0654b1')
  })

  it('keeps the light hue on a dark background', () => {
    const colors = { light: '#e1d0bf', dark: '#5a534c' }

    expect(getBestColor(colors, '#121212')).toBe('#e1d0bf')
  })
})

function hueOf(color: string): number {
  const [r, g, b] = decomposeColor(color).values.map(value => value / 255)
  const max = Math.max(r, g, b)
  const delta = max - Math.min(r, g, b)
  const hue =
    max === r
      ? ((g - b) / delta + 6) % 6
      : max === g
        ? (b - r) / delta + 2
        : (r - g) / delta + 4
  return hue * 60
}
