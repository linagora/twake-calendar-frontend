import { setupStore } from '@common/app/store'
import { setLanguage } from '@common/features/Settings/SettingsSlice'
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
})
