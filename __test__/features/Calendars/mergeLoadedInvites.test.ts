import type { UserWithAccess } from '@common/components/Calendar/CalendarAccessRights'
import { mergeLoadedInvites } from '@common/components/Calendar/CalendarAccessRights/mergeLoadedInvites'
import type { AccessRight } from '@common/types/CalendarTypes'

const user = (name: string, accessRight: AccessRight): UserWithAccess => ({
  displayName: name,
  email: `${name}@example.com`,
  accessRight
})

describe('mergeLoadedInvites', () => {
  it('shows the first load as loaded', () => {
    const loaded = [user('alice', 2), user('bob', 3)]

    expect(mergeLoadedInvites([], [], loaded)).toEqual(loaded)
  })

  it('drops a sharee revoked on the server, even when still in the dialog', () => {
    const previous = [user('alice', 2), user('bob', 3)]

    expect(mergeLoadedInvites(previous, previous, [user('alice', 2)])).toEqual([
      user('alice', 2)
    ])
  })

  it('drops every sharee when the server lists none any more', () => {
    const previous = [user('alice', 2), user('bob', 3)]

    expect(mergeLoadedInvites(previous, previous, [])).toEqual([])
  })

  it('shows the right the server changed in the meantime', () => {
    const previous = [user('alice', 3)]

    expect(mergeLoadedInvites(previous, previous, [user('alice', 2)])).toEqual([
      user('alice', 2)
    ])
  })

  it('keeps the changes made in the dialog on sharees the server left untouched', () => {
    const previous = [user('alice', 2), user('bob', 3)]
    const current = [user('alice', 5)]

    expect(mergeLoadedInvites(current, previous, previous)).toEqual([
      user('alice', 5)
    ])
  })

  it('keeps a sharee added in the dialog and absent from both loads', () => {
    const previous = [user('alice', 2)]
    const current = [user('alice', 2), user('carol', 3)]

    expect(mergeLoadedInvites(current, previous, previous)).toEqual(current)
  })

  it('matches sharees by address whatever its case', () => {
    const previous = [user('alice', 2)]
    const current = [{ ...user('alice', 5), email: 'ALICE@example.com ' }]

    expect(mergeLoadedInvites(current, previous, previous)).toEqual(current)
  })
})
