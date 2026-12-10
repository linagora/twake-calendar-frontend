import { toRejectedError } from '@common/utils/errorUtils'
import { ReducerCreators } from '@reduxjs/toolkit'
import { DomainSettings } from '../domainSettings'
import { fetchDomainSettings } from '../UserDao'
import { RejectedError, UserState } from '../UserSlice'

// Settings that cannot be read leave the features shown: the user keeps a
// working application rather than an error page.
export const getDomainSettingsThunk = (create: ReducerCreators<UserState>) =>
  create.asyncThunk<DomainSettings, void, { rejectValue: RejectedError }>(
    async (_, { rejectWithValue }) => {
      try {
        return await fetchDomainSettings()
      } catch (err) {
        console.warn('The settings of the domain cannot be read:', err)
        return rejectWithValue(toRejectedError(err))
      }
    },
    {
      fulfilled: (state, action) => {
        state.domainSettings = action.payload
      }
    }
  )
