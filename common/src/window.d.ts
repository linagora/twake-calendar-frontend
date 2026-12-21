import type { AppIconProps } from '@common/components/Menubar/Menubar'
import type { MutableRefObject } from 'react'
import type { CalendarApi } from '@fullcalendar/react'

export {}

declare global {
  interface Window {
    SSO_BASE_URL: string
    SSO_CLIENT_ID: string
    SSO_SCOPE: string
    SSO_REDIRECT_URI: string
    SSO_RESPONSE_TYPE: 'code'
    SSO_CODE_CHALLENGE_METHOD: 'S256'
    SSO_POST_LOGOUT_REDIRECT: string

    CALENDAR_BASE_URL: string
    DAV_BASE_URL: string
    CALDAV_PREFER_HANDLING?: 'strict'
    MAIL_SPA_URL: string
    CHAT_SPA_URL: string
    VIDEO_CONFERENCE_BASE_URL: string
    MEET_BACKEND_INTEGRATION: boolean | undefined
    TDRIVE_ENABLED: boolean | undefined
    // Bytes, unset to disable
    TDRIVE_MAX_FILE_SIZE: number | undefined
    TDRIVE_MAX_TOTAL_FILE_SIZE: number | undefined
    ENABLE_ATTACHMENT_UPLOAD: boolean | undefined
    WORKPLACE_FQDN_FALLBACK: string | undefined
    SUPPORT_URL: string
    PRIVACY_URL: string
    TERMS_URL: string
    LANDING_PAGE_URL: string

    SENTRY_DSN: string | undefined

    APP_VERSION: string

    DEBUG: boolean
    LANG: string
    // Texts of the deployment, per language, from the optional i18n-overrides.js
    I18N_OVERRIDES?: Record<string, Record<string, unknown>>

    WEBSOCKET_URL: string
    WS_DEBOUNCE_PERIOD_MS: number
    WS_SKIP_DELAY_MS: number
    WS_PING_PERIOD_MS: number
    WS_PING_TIMEOUT_PERIOD_MS: number

    appList: AppIconProps[]

    __calendarRef?: MutableRefObject<CalendarApi | null>

    ENABLE_CREATE_BOOKING: boolean

    BOOKING_LINK_ENABLED: boolean | undefined

    ENABLE_EVENT_ATTACHMENTS: boolean | undefined

    ENABLE_REFRESH_BUTTON: boolean | undefined

    ASK_FOR_TZ_UPDATE: boolean

    displayOrgAvatar?: boolean

    __ws?: WebSocket

    HIDE_LANGUAGE_SELECTOR: boolean

    // Hidden where Twake Workplace common settings own the theme
    HIDE_THEME_SELECTOR: boolean

    PUBLIC_PAGE_BASE: string | undefined

    // Twake Harness, for the search of a meeting slot. Unset: no search.
    HARNESS_BASE_URL: string | undefined
  }
}
