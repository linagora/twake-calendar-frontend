import { cloneDeep, isPlainObject } from 'lodash'

type Dictionary = Record<string, unknown>

/**
 * The texts a deployment puts in place of the ones of the product, per
 * language, from the optional `i18n-overrides.js` served next to `.env.js`:
 *
 *   var I18N_OVERRIDES = {
 *     fr: { 'calendar.team': "Calendriers d'unité" }
 *   }
 *
 * A key is the dotted path of a text in the locale files
 * (`common/src/locales/<lang>.json`), or a nested object of the same shape.
 */
export type I18nOverrides = Record<string, Dictionary>

/**
 * The dictionary of a language with the overrides of the deployment for that
 * language applied on top. An override replaces a text of the product only: a
 * key the product does not have, or a value that is not a string, is left out,
 * with a warning in the console. Neither argument is changed.
 */
export function applyI18nOverrides<T extends object>(
  dictionary: T,
  overrides: unknown
): T {
  if (!isPlainObject(overrides)) return dictionary
  const result = cloneDeep(dictionary) as Dictionary
  Object.entries(overrides as Dictionary).forEach(([path, value]) => {
    replaceTexts(result, nestedPatch(path, value), '')
  })
  return result as T
}

/**
 * The dotted path as nested plain objects, every segment an own key: a
 * numeric segment (`months.standalone.0`) stays an object key, and a segment
 * such as `constructor` or `__proto__` reaches the check of the texts of the
 * product, which leaves it out with a warning.
 */
function nestedPatch(path: string, value: unknown): Dictionary {
  return path
    .split('.')
    .reduceRight<unknown>(
      (inner, key) => ({ [key]: inner }),
      value
    ) as Dictionary
}

function replaceTexts(
  target: Dictionary,
  patch: Dictionary,
  prefix: string
): void {
  Object.entries(patch).forEach(([key, value]) => {
    const path = prefix + key
    const current = Object.hasOwn(target, key) ? target[key] : undefined
    if (typeof current === 'string' && typeof value === 'string') {
      target[key] = value
    } else if (isPlainObject(current) && isPlainObject(value)) {
      replaceTexts(current as Dictionary, value as Dictionary, `${path}.`)
    } else {
      console.warn(
        `i18n-overrides.js: ${path} is not a text of the product, left out`
      )
    }
  })
}

/**
 * The locales of the product with the overrides of the deployment
 * (`window.I18N_OVERRIDES`) applied to each language.
 */
export function withI18nOverrides<T extends Record<string, object>>(
  locales: T,
  overrides: unknown = typeof window === 'undefined'
    ? undefined
    : window.I18N_OVERRIDES
): T {
  if (!isPlainObject(overrides)) return locales
  const byLanguage = overrides as I18nOverrides
  return Object.fromEntries(
    Object.entries(locales).map(([lang, dictionary]) => [
      lang,
      applyI18nOverrides(dictionary, byLanguage[lang])
    ])
  ) as T
}
