import type { RootState } from '@common/app/store'
import { resolveVisioTemplate } from '@common/utils/videoConferenceUtils'

/**
 * The Meet of the user: VIDEO_CONFERENCE_BASE_URL resolved as for a new
 * meeting link, null when unset.
 */
export const selectMeetUrl = (state: RootState): string | null => {
  const template = window.VIDEO_CONFERENCE_BASE_URL
  if (!template) return null
  const user = state.user.userData
  return resolveVisioTemplate(template, {
    localpart: user?.email?.split('@')[0],
    workplaceFqdn: user?.workplaceFqdn,
    workplaceFqdnFallback: window.WORKPLACE_FQDN_FALLBACK
  })
}
