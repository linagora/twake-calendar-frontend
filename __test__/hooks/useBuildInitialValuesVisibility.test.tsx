import { setupStore } from '@common/app/store'
import { useBuildInitialValues } from '@common/components/Event/hooks/useBuildInitialValues'
import { DomainSettings } from '@common/features/User/domainSettings'
import { CalendarEvent } from '@common/types/EventsTypes'
import { renderHook } from '@testing-library/react'
import { PropsWithChildren } from 'react'
import { Provider } from 'react-redux'

const domainWith = (
  calendarPublicVisibilitySettingEnabled: boolean
): DomainSettings => ({
  resourceSearchEnabled: true,
  calendarPublicVisibilitySettingEnabled,
  defaultCalendarPublicVisibility: 'private'
})

const renderInitialValues = (
  domainSettings: DomainSettings,
  event?: CalendarEvent
) => {
  const store = setupStore({
    user: {
      userData: { openpaasId: 'user1' },
      domainSettings
    }
  } as never)
  const wrapper = ({ children }: PropsWithChildren) => (
    <Provider store={store}>{children}</Provider>
  )
  return renderHook(() => useBuildInitialValues({ event }), { wrapper }).result
    .current
}

const publicEvent = {
  uid: 'event1',
  title: 'Public',
  start: '2026-07-20T10:00:00Z',
  end: '2026-07-20T11:00:00Z',
  class: 'PUBLIC'
} as CalendarEvent

describe('useBuildInitialValues - visibility set by the domain', () => {
  it('keeps the class of an event when the user may choose it', () => {
    expect(renderInitialValues(domainWith(true), publicEvent).eventClass).toBe(
      'PUBLIC'
    )
  })

  it('makes new events private when the domain does not let users choose', () => {
    expect(renderInitialValues(domainWith(false)).eventClass).toBe('PRIVATE')
  })

  it('makes edited events private when the domain does not let users choose', () => {
    expect(renderInitialValues(domainWith(false), publicEvent).eventClass).toBe(
      'PRIVATE'
    )
  })
})
