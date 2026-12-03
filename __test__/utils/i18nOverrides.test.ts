import type { MockInstance } from 'vitest'
import {
  applyI18nOverrides,
  withI18nOverrides
} from '@common/utils/i18nOverrides'
import fr from '@common/locales/fr.json'

const dictionary = {
  calendar: { team: "Calendriers d'équipe", mine: 'Mes calendriers' },
  tooltip: { teamOrganizer: "%{displayName} a organisé pour l'équipe" }
}

describe('applyI18nOverrides', () => {
  let warn: MockInstance

  beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => warn.mockRestore())

  it('replaces a text given by its dotted path, keeping the others', () => {
    const result = applyI18nOverrides(dictionary, {
      'calendar.team': "Calendriers d'unité"
    })
    expect(result.calendar).toEqual({
      team: "Calendriers d'unité",
      mine: 'Mes calendriers'
    })
    expect(result.tooltip).toEqual(dictionary.tooltip)
  })

  it('replaces texts given as nested objects, mixed with dotted paths', () => {
    const result = applyI18nOverrides(dictionary, {
      calendar: { team: "Calendriers d'unité" },
      'tooltip.teamOrganizer': "%{displayName} a organisé pour l'unité"
    })
    expect(result.calendar.team).toBe("Calendriers d'unité")
    expect(result.calendar.mine).toBe('Mes calendriers')
    expect(result.tooltip.teamOrganizer).toBe(
      "%{displayName} a organisé pour l'unité"
    )
  })

  it('does not change the dictionary of the product', () => {
    applyI18nOverrides(dictionary, { 'calendar.team': 'x' })
    expect(dictionary.calendar.team).toBe("Calendriers d'équipe")
  })

  it('leaves out unknown keys, non-string values and groups replaced by a text, with a warning', () => {
    const result = applyI18nOverrides(dictionary, {
      'calendar.unknown': 'x',
      'calendar.mine': 42,
      calendar: 'x',
      'calendar.team.deeper': 'x',
      'constructor.name': 'x'
    })
    expect(result).toEqual(dictionary)
    expect(warn).toHaveBeenCalledWith(
      'i18n-overrides.js: calendar.unknown is not a text of the product, left out'
    )
    expect(warn).toHaveBeenCalledWith(
      'i18n-overrides.js: constructor is not a text of the product, left out'
    )
    expect(warn).toHaveBeenCalledTimes(5)
  })

  it('leaves out a __proto__ path without polluting the prototype', () => {
    const result = applyI18nOverrides(dictionary, {
      '__proto__.polluted': 'x'
    })
    expect(result).toEqual(dictionary)
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
    expect(warn).toHaveBeenCalledTimes(1)
  })

  it('replaces a text whose key is numeric, given by its dotted path', () => {
    const result = applyI18nOverrides(fr, { 'months.standalone.0': 'JANVIER' })
    expect(result.months.standalone['0']).toBe('JANVIER')
    expect(result.months.standalone['1']).toBe(fr.months.standalone['1'])
    expect(warn).not.toHaveBeenCalled()
  })

  it('returns the dictionary as is without overrides', () => {
    expect(applyI18nOverrides(dictionary, undefined)).toBe(dictionary)
    expect(applyI18nOverrides(dictionary, 'x')).toBe(dictionary)
  })
})

describe('withI18nOverrides', () => {
  it('applies the overrides of each language to that language only', () => {
    const en = { calendar: { team: 'Team calendars' } }
    const locales = withI18nOverrides(
      { en, fr: dictionary },
      { fr: { 'calendar.team': "Calendriers d'unité" } }
    )
    expect(locales.fr.calendar.team).toBe("Calendriers d'unité")
    expect(locales.en).toBe(en)
  })

  it('returns the locales as is when the deployment has no overrides', () => {
    const locales = { fr: dictionary }
    expect(withI18nOverrides(locales, undefined)).toBe(locales)
  })

  it('reads window.I18N_OVERRIDES by default', () => {
    vi.stubGlobal('window', {
      I18N_OVERRIDES: { fr: { 'calendar.team': "Calendriers d'unité" } }
    })
    try {
      expect(withI18nOverrides({ fr }).fr.calendar.team).toBe(
        "Calendriers d'unité"
      )
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
