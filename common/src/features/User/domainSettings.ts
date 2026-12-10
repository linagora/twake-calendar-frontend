import { useAppSelector } from '@common/app/hooks'

export type CalendarVisibility = 'public' | 'private'

/**
 * The settings of the domain of the user, set by its administrator in Twake
 * Calendar Admin and read from the side service (GET /api/domain/settings).
 */
export interface DomainSettings {
  resourceSearchEnabled: boolean
  calendarPublicVisibilitySettingEnabled: boolean
  defaultCalendarPublicVisibility: 'read' | 'private'
}

// Until the settings are read, and when they cannot be (a side service that
// predates them), every feature shows, as the side service defaults do.
export const DEFAULT_DOMAIN_SETTINGS: DomainSettings = {
  resourceSearchEnabled: true,
  calendarPublicVisibilitySettingEnabled: true,
  defaultCalendarPublicVisibility: 'private'
}

export function normalizeDomainSettings(
  data: Partial<Record<keyof DomainSettings, unknown>>
): DomainSettings {
  return {
    resourceSearchEnabled: data.resourceSearchEnabled !== false,
    calendarPublicVisibilitySettingEnabled:
      data.calendarPublicVisibilitySettingEnabled !== false,
    defaultCalendarPublicVisibility:
      data.defaultCalendarPublicVisibility === 'read' ? 'read' : 'private'
  }
}

function useDomainSettings(): DomainSettings {
  return useAppSelector(
    state => state.user.domainSettings ?? DEFAULT_DOMAIN_SETTINGS
  )
}

/** Whether the user may look for and book resources. */
export function useResourceSearchEnabled(): boolean {
  return useDomainSettings().resourceSearchEnabled
}

const CALENDAR_SEARCH_OBJECT_TYPES = ['user', 'resource', 'team-calendar']
const CALENDAR_SEARCH_OBJECT_TYPES_WITHOUT_RESOURCES = ['user', 'team-calendar']

/** What the search of the calendars to look at finds. */
export function useCalendarSearchObjectTypes(): string[] {
  return useResourceSearchEnabled()
    ? CALENDAR_SEARCH_OBJECT_TYPES
    : CALENDAR_SEARCH_OBJECT_TYPES_WITHOUT_RESOURCES
}

/** Whether the user may choose the public visibility of calendars and events. */
export function usePublicVisibilitySettingEnabled(): boolean {
  return useDomainSettings().calendarPublicVisibilitySettingEnabled
}

/**
 * The visibility a new calendar gets: public, as the picker offers it first,
 * or the default of the domain when the user may not choose it.
 */
export function useNewCalendarVisibility(): CalendarVisibility {
  const settings = useDomainSettings()
  if (settings.calendarPublicVisibilitySettingEnabled) return 'public'
  return settings.defaultCalendarPublicVisibility === 'read'
    ? 'public'
    : 'private'
}
