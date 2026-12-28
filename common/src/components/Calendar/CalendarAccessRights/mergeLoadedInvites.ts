import { normalizeEmail } from '@common/utils/normalizeEmail'
import type { UserInCalendar, UserWithAccess } from './index'

const byEmail = (users: UserWithAccess[]): Map<string, UserWithAccess> =>
  new Map(
    users
      .filter(u => !!normalizeEmail(u.email))
      .map(u => [normalizeEmail(u.email), u])
  )

const isUnchangedOnServer = (
  loaded: UserWithAccess,
  previous: UserWithAccess | undefined
): boolean => !!previous && previous.accessRight === loaded.accessRight

/**
 * Merges a fresh load of the sharees of a calendar into the list the dialog
 * shows, against the load the dialog started from (three-way merge):
 * - a sharee the server changed (added, or right modified) shows as loaded;
 * - a sharee the server left untouched keeps what the user did in the dialog
 *   (right changed, or removed);
 * - a sharee the server revoked is dropped, even when still in the dialog;
 * - a sharee added in the dialog, absent from both loads, is kept.
 */
export function mergeLoadedInvites(
  current: UserWithAccess[],
  previousLoad: UserWithAccess[],
  freshLoad: UserWithAccess[]
): UserWithAccess[] {
  const currentMap = byEmail(current)
  const previousMap = byEmail(previousLoad)
  const freshMap = byEmail(freshLoad)

  const fromServer = freshLoad.flatMap(loaded => {
    const email = normalizeEmail(loaded.email)
    if (!isUnchangedOnServer(loaded, previousMap.get(email))) return [loaded]
    const local = currentMap.get(email)
    return local ? [local] : []
  })

  const addedInDialog = current.filter(user => {
    const email = normalizeEmail(user.email)
    return !freshMap.has(email) && !previousMap.has(email)
  })

  return [...fromServer, ...addedInDialog]
}

/**
 * The entries of a previous load for the sharees whose lookup failed, with the
 * right the server now gives them: they are still shared, only their details
 * are unknown.
 */
export function withUnresolvedFrom(
  previousLoad: UserWithAccess[],
  unresolved: UserInCalendar[]
): UserWithAccess[] {
  const accessById = new Map(unresolved.map(user => [user.id, user.access]))
  return previousLoad.flatMap(user => {
    const access = user.openpaasId ? accessById.get(user.openpaasId) : undefined
    return access === undefined ? [] : [{ ...user, accessRight: access }]
  })
}
