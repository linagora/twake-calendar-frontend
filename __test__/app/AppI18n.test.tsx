import { setupStore } from '@common/app/store'
import { setLanguage } from '@common/features/Settings/SettingsSlice'
import { setLanguage as setUserLanguage } from '@common/features/User/UserSlice'
import { AppI18n } from '@common/app/AppI18n'
import { render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import { useI18n } from 'twake-i18n'

const TeamCalendars = () => {
  const { t } = useI18n()
  return (
    <>
      <p>{t('calendar.team')}</p>
      <p>{t('calendar.other')}</p>
    </>
  )
}

const renderAppI18n = (language = 'en') => {
  const store = setupStore()
  store.dispatch(setLanguage(language))
  return render(
    <Provider store={store}>
      <AppI18n>
        <TeamCalendars />
      </AppI18n>
    </Provider>
  )
}

describe('AppI18n', () => {
  afterEach(() => {
    delete window.I18N_OVERRIDES
    localStorage.clear()
  })

  it('shows the texts of the product without overrides', () => {
    renderAppI18n()
    expect(screen.getByText('Team calendars')).toBeInTheDocument()
  })

  it('shows the wording of the deployment from window.I18N_OVERRIDES', () => {
    window.I18N_OVERRIDES = {
      en: { 'calendar.team': 'Unit calendars' },
      fr: { 'calendar.team': "Calendriers d'unité" }
    }
    renderAppI18n()
    expect(screen.getByText('Unit calendars')).toBeInTheDocument()
    expect(screen.getByText('Other calendars')).toBeInTheDocument()
  })

  it('applies the overrides of the language of the user', () => {
    window.I18N_OVERRIDES = {
      en: { 'calendar.team': 'Unit calendars' },
      fr: { 'calendar.team': "Calendriers d'unité" }
    }
    renderAppI18n('fr')
    expect(screen.getByText("Calendriers d'unité")).toBeInTheDocument()
    expect(screen.getByText('Autres calendriers')).toBeInTheDocument()
  })

  it('keeps the language of the account in the browser for the fallback page', () => {
    const store = setupStore()
    store.dispatch(setUserLanguage('de'))
    render(
      <Provider store={store}>
        <AppI18n>
          <TeamCalendars />
        </AppI18n>
      </Provider>
    )
    expect(screen.getByText('Teamkalender')).toBeInTheDocument()
    expect(localStorage.getItem('lang')).toBe('de')
  })

  it('replaces the language kept in the browser by the one of the account', () => {
    localStorage.setItem('lang', 'es')
    const store = setupStore()
    store.dispatch(setUserLanguage('en'))
    render(
      <Provider store={store}>
        <AppI18n>
          <TeamCalendars />
        </AppI18n>
      </Provider>
    )
    expect(localStorage.getItem('lang')).toBe('en')
  })

  it('still shows the calendar when the browser refuses to keep the language', () => {
    const setItem = vi
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation(() => {
        throw new DOMException('Storage full', 'QuotaExceededError')
      })
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const store = setupStore()
      store.dispatch(setUserLanguage('de'))
      render(
        <Provider store={store}>
          <AppI18n>
            <TeamCalendars />
          </AppI18n>
        </Provider>
      )
      expect(screen.getByText('Teamkalender')).toBeInTheDocument()
    } finally {
      setItem.mockRestore()
      consoleError.mockRestore()
    }
  })

  it('keeps nothing in the browser without a language for the account', () => {
    const store = setupStore()
    render(
      <Provider store={store}>
        <AppI18n>
          <TeamCalendars />
        </AppI18n>
      </Provider>
    )
    expect(localStorage.getItem('lang')).toBeNull()
  })
})
