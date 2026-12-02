import {
  darkenToContrast,
  isColorless,
  lightenToContrast,
  toHsl
} from '@common/utils/colorContrast'
import { getContrastRatio } from '@mui/material/styles'

describe('toHsl', () => {
  it('converts primary and gray colors', () => {
    expect(toHsl('#ff0000')).toEqual([0, 100, 50])
    expect(toHsl('#0000ff')).toEqual([240, 100, 50])
    expect(toHsl('#808080')[1]).toBe(0)
  })
})

describe('isColorless', () => {
  it('tells grays from tinted colors', () => {
    expect(isColorless('#5a534c')).toBe(true)
    expect(isColorless('#e1d0bf')).toBe(false)
  })
})

describe('darkenToContrast', () => {
  it('stops as soon as the contrast is reached', () => {
    const darkened = darkenToContrast('#c8e6ff', '#fff')

    const ratio = getContrastRatio(darkened, '#fff')
    expect(ratio).toBeGreaterThanOrEqual(3)
    expect(ratio).toBeLessThan(3.5)
  })

  it('reaches the contrast asked', () => {
    const darkened = darkenToContrast('#c8e6ff', '#fff', 4.5)

    expect(getContrastRatio(darkened, '#fff')).toBeGreaterThanOrEqual(4.5)
  })

  it('keeps a color that already has the contrast', () => {
    expect(darkenToContrast('#0654b1', '#fff')).toBe('#0654b1')
  })
})

describe('lightenToContrast', () => {
  it('reaches the contrast asked on a dark background', () => {
    const lightened = lightenToContrast('#0654b1', '#121212', 4.5)

    expect(getContrastRatio(lightened, '#121212')).toBeGreaterThanOrEqual(4.5)
  })
})
