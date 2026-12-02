import {
  decomposeColor,
  getContrastRatio,
  hslToRgb,
  lighten
} from '@linagora/twake-mui'

// Contrast that WCAG asks of UI components such as borders and checkboxes
// (1.4.11) and of normal text (1.4.3)
export const MIN_UI_CONTRAST = 3
export const MIN_TEXT_CONTRAST = 4.5

// Saturation given to a pale color darkened for a light background: below it
// the darkened pastels all look the same gray-brown
const MIN_DARKENED_SATURATION = 55

// On a dark background, lighten the color until it reaches the contrast
// asked, keeping its hue
export function lightenToContrast(
  color: string,
  background: string,
  minContrast = MIN_UI_CONTRAST
): string {
  let lightened = color
  for (
    let coefficient = 0.1;
    getContrastRatio(lightened, background) < minContrast && coefficient < 1;
    coefficient += 0.1
  ) {
    lightened = lighten(color, coefficient)
  }
  return lightened
}

// On a light background, lower the lightness of the color until it reaches
// the contrast asked, keeping its hue and giving it enough saturation to stay
// recognizable
export function darkenToContrast(
  color: string,
  background: string,
  minContrast = MIN_UI_CONTRAST
): string {
  const [hue, saturation, lightness] = toHsl(color)
  const tinted = isColorless(color)
    ? saturation
    : Math.max(saturation, MIN_DARKENED_SATURATION)
  let darkened = color
  for (
    let level = Math.round(lightness);
    level >= 0 && getContrastRatio(darkened, background) < minContrast;
    level--
  ) {
    darkened = hslToRgb(
      `hsl(${Math.round(hue)}, ${Math.round(tinted)}%, ${level}%)`
    )
  }
  return darkened
}

// Hue in degrees, saturation and lightness in percent
export function toHsl(color: string): [number, number, number] {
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

export function isColorless(color: string): boolean {
  const [r, g, b] = decomposeColor(color).values
  return Math.max(r, g, b) - Math.min(r, g, b) < 16
}
