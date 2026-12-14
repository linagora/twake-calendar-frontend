import { createAppSlice } from '@common/app/createAppSlice'
import { PayloadAction } from '@reduxjs/toolkit'
import {
  getDomainSettingsThunk,
  getOpenPaasUserDataThunk,
  updateUserConfigurationsThunk
} from './services'
import { DEFAULT_DOMAIN_SETTINGS, DomainSettings } from './domainSettings'
import type { ThemeSetting } from '@common/features/Settings/constants'
import {
  OidcUserInfo,
  toUserData,
  userData,
  userOrganiser
} from './userDataTypes'

// Type for core config datetime
interface DatetimeConfig {
  timeZone: string | null
  // Missing on deployments that predate the setting: there the automatic
  // detection is remembered client side instead.
  autoDetect?: boolean
  [key: string]: unknown
}

// Type for core config
interface CoreConfig {
  language: string | null
  // Missing until loaded, and on backends that predate the setting
  theme?: ThemeSetting | null
  datetime: DatetimeConfig
  [key: string]: unknown
}

export interface RejectedError {
  message: string
  status?: number
}

export interface UserState {
  userData: userData
  organiserData: userOrganiser
  tokens: Record<string, string> | null
  coreConfig: CoreConfig
  alarmEmailsEnabled: boolean | null
  domainSettings: DomainSettings
  loading: boolean
  error: string | null
}

const initialState: UserState = {
  userData: {} as userData,
  organiserData: new userOrganiser(),
  tokens: null,
  coreConfig: {
    language: null,
    datetime: {
      timeZone: null
    }
  },
  alarmEmailsEnabled: null,
  domainSettings: DEFAULT_DOMAIN_SETTINGS,
  loading: true,
  error: null
}

const UserSlice = createAppSlice({
  name: 'user',
  initialState,
  reducers: create => ({
    // Regular reducers
    setUserData: create.reducer(
      (state, action: PayloadAction<userData | OidcUserInfo>) => {
        const normalized = toUserData(action.payload)
        state.userData = normalized
        // Reassign a full-fledged userOrganiser instance so that consumers (e.g.
        // makeVevent) can rely on its methods (asJcal/asMailto) being available.
        state.organiserData = new userOrganiser({
          cn: normalized.sub,
          cal_address: `mailto:${normalized.email}`
        })
        state.loading = false
      }
    ),
    setTokens: create.reducer(
      (state, action: PayloadAction<Record<string, string>>) => {
        state.tokens = action.payload
      }
    ),
    setLanguage: create.reducer((state, action: PayloadAction<string>) => {
      state.coreConfig.language = action.payload
      if (state.userData) {
        state.userData.language = action.payload
      }
    }),
    setTimezone: create.reducer(
      (state, action: PayloadAction<string | null>) => {
        if (!state.coreConfig.datetime) {
          state.coreConfig.datetime = { timeZone: null }
        }
        state.coreConfig.datetime.timeZone = action.payload
        if (state.userData) {
          state.userData.timezone = action.payload
        }
      }
    ),
    setAlarmEmails: create.reducer((state, action: PayloadAction<boolean>) => {
      state.alarmEmailsEnabled = action.payload
    }),
    setUserError: create.reducer((state, action: PayloadAction<string>) => {
      state.error = action.payload
    }),
    clearError: create.reducer(state => {
      state.error = null
    }),
    // Thunks using create.asyncThunk
    getOpenPaasUserData: getOpenPaasUserDataThunk(create),
    getDomainSettings: getDomainSettingsThunk(create),
    updateUserConfigurations: updateUserConfigurationsThunk(create)
  })
})

export const {
  setUserData,
  setTokens,
  setLanguage,
  setTimezone,
  setAlarmEmails,
  setUserError,
  clearError,
  // Thunks
  getOpenPaasUserData,
  getDomainSettings,
  updateUserConfigurations
} = UserSlice.actions

export default UserSlice.reducer
