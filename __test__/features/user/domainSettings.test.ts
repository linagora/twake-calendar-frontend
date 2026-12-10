/**
 * @vitest-environment jsdom
 */
import { configureStore } from '@reduxjs/toolkit'
import { renderHook } from '@testing-library/react'
import { createElement, PropsWithChildren } from 'react'
import { Provider } from 'react-redux'
import {
  DEFAULT_DOMAIN_SETTINGS,
  normalizeDomainSettings,
  useCalendarSearchObjectTypes
} from '@common/features/User/domainSettings'
import { fetchDomainSettings } from '@common/features/User/UserDao'
import userReducer, { getDomainSettings } from '@common/features/User/UserSlice'
import { api } from '@common/utils/apiUtils'

vi.mock('@common/utils/apiUtils', () => ({
  api: { get: vi.fn() }
}))

const mockGet = api.get as unknown as ReturnType<typeof vi.fn>

const answer = (body: unknown): void => {
  mockGet.mockResolvedValue({ json: () => Promise.resolve(body) })
}

const makeStore = () => configureStore({ reducer: { user: userReducer } })

describe('domain settings', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  it('reads the settings of the domain of the user from the side service', async () => {
    answer({
      userSearchMode: 'limited',
      resourceSearchEnabled: false,
      defaultCalendarPublicVisibility: 'read',
      calendarPublicVisibilitySettingEnabled: false
    })

    await expect(fetchDomainSettings()).resolves.toEqual({
      resourceSearchEnabled: false,
      calendarPublicVisibilitySettingEnabled: false,
      defaultCalendarPublicVisibility: 'read'
    })
    expect(mockGet).toHaveBeenCalledWith('api/domain/settings')
  })

  it('shows the features a setting does not mention', () => {
    expect(normalizeDomainSettings({})).toEqual(DEFAULT_DOMAIN_SETTINGS)
  })

  it('keeps the settings read in the store', async () => {
    answer({
      resourceSearchEnabled: false,
      defaultCalendarPublicVisibility: 'private',
      calendarPublicVisibilitySettingEnabled: true
    })
    const store = makeStore()

    await store.dispatch(getDomainSettings())

    expect(store.getState().user.domainSettings).toEqual({
      resourceSearchEnabled: false,
      calendarPublicVisibilitySettingEnabled: true,
      defaultCalendarPublicVisibility: 'private'
    })
  })

  it('keeps every feature shown when the settings cannot be read', async () => {
    mockGet.mockRejectedValue(new Error('404 Not Found'))
    const store = makeStore()

    await store.dispatch(getDomainSettings())

    expect(store.getState().user.domainSettings).toEqual(
      DEFAULT_DOMAIN_SETTINGS
    )
    expect(store.getState().user.error).toBeNull()
  })

  it.each([
    [true, ['user', 'resource', 'team-calendar']],
    [false, ['user', 'team-calendar']]
  ])(
    'looks for resources among the calendars to show when resource search is %s',
    async (resourceSearchEnabled, objectTypes) => {
      answer({ resourceSearchEnabled })
      const store = makeStore()
      await store.dispatch(getDomainSettings())
      const wrapper = ({ children }: PropsWithChildren) =>
        createElement(Provider, { store }, children)

      const { result } = renderHook(() => useCalendarSearchObjectTypes(), {
        wrapper
      })

      expect(result.current).toEqual(objectTypes)
    }
  )
})
