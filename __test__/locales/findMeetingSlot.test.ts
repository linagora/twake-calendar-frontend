import de from '@common/locales/de.json'
import en from '@common/locales/en.json'
import es from '@common/locales/es.json'
import fr from '@common/locales/fr.json'
import itIT from '@common/locales/it.json'
import ru from '@common/locales/ru.json'
import vi from '@common/locales/vi.json'

const locales = { de, en, es, fr, it: itIT, ru, vi }

type Tree = { [key: string]: string | Tree }

const flatten = (tree: Tree, prefix = ''): Record<string, string> =>
  Object.entries(tree).reduce<Record<string, string>>(
    (all, [key, value]) =>
      typeof value === 'string'
        ? { ...all, [`${prefix}${key}`]: value }
        : { ...all, ...flatten(value, `${prefix}${key}.`) },
    {}
  )

const flat = Object.fromEntries(
  Object.entries(locales).map(([lang, tree]) => [lang, flatten(tree as Tree)])
)

// Keys that ru and vi already held apart from the others before the feature
const KNOWN_DRIFT = new Set([
  'tooltip.chat',
  'attendees.chat',
  'attendees.createEvent'
])

// The French copy of the approved design (Dialogue.dc.html)
const DESIGN_COPY = [
  'Trouver un créneau',
  'Changer de créneau',
  'Revenir au formulaire',
  'Utiliser ce créneau',
  'Utiliser quand même',
  'Préciser la demande',
  'Préciser',
  'Chercher la semaine suivante',
  'Agenda non visible',
  'Tout le monde est libre.'
]

describe('Trouver un créneau: locales', () => {
  it.each(DESIGN_COPY)('French says « %s »', copy => {
    expect(Object.values(flat.fr)).toContain(copy)
  })

  it.each(DESIGN_COPY)(
    'every locale translates « %s » under the same key',
    copy => {
      const key = Object.keys(flat.fr).find(k => flat.fr[k] === copy)
      expect(key).toBeDefined()
      for (const [lang, strings] of Object.entries(flat)) {
        expect(strings[key as string], `${lang} lacks ${key}`).toEqual(
          expect.any(String)
        )
        expect(strings[key as string].length).toBeGreaterThan(0)
      }
    }
  )

  it('holds the same keys in every locale', () => {
    const all = new Set(
      Object.values(flat).flatMap(strings => Object.keys(strings))
    )
    for (const key of KNOWN_DRIFT) all.delete(key)
    for (const [lang, strings] of Object.entries(flat)) {
      const missing = [...all].filter(key => !(key in strings))
      expect(missing, `${lang} lacks`).toEqual([])
    }
  })

  it('says « Frei für 1 Teilnehmenden » in the singular in German', () => {
    const key = Object.keys(flat.fr).find(k =>
      flat.fr[k].startsWith('Libre pour %{smart_count} participant')
    )
    expect(key).toBeDefined()
    const forms = flat.de[key as string].split('||||').map(f => f.trim())

    expect(forms).toHaveLength(2)
    expect(forms[0]).toBe('Frei für %{smart_count} Teilnehmenden.')
  })
})
