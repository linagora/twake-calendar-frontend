import type { Mock } from 'vitest'
import { AccessTab } from '@common/components/Calendar/AccessTab'
import {
  CalendarAccessRights,
  UserWithAccess
} from '@common/components/Calendar/CalendarAccessRights'
import CalendarPopover from '@common/components/Calendar/CalendarModal'
import { AccessRight, Calendar } from '@common/types/CalendarTypes'
import * as delegationThunks from '@common/features/Calendars/CalendarSlice'
import * as eventThunks from '@common/features/Calendars/CalendarSlice'
import { fetchUserById } from '@common/features/User/UserDao'
import { accessRightToDavProp } from '@common/utils/accessRightToDavProp'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderWithProviders } from '../../utils/Renderwithproviders'

vi.mock('@common/utils/apiUtils', () => ({
  api: { post: vi.fn() }
}))

vi.mock('@common/features/User/UserDao', () => ({
  fetchUserById: vi.fn()
}))

vi.mock('@common/features/Calendars/CalendarDAO', () => ({
  fetchSecretLink: vi.fn().mockResolvedValue({ secretLink: '' }),
  fetchCalendarExport: vi.fn(),
  updateDelegationCalendar: vi.fn()
}))

const mockThunkWithUnwrap = (resolvedValue: unknown = {}) =>
  vi.fn().mockImplementation(() => {
    const result = Object.assign(Promise.resolve(resolvedValue), {
      unwrap: () => Promise.resolve(resolvedValue)
    })
    return vi.fn().mockReturnValue(result)
  })

describe('accessRightToDavProp', () => {
  it('maps 5 (ADMIN) → dav:administration', () => {
    expect(accessRightToDavProp(5)).toBe('dav:administration')
  })

  it('maps 3 (EDITOR) → dav:read-write', () => {
    expect(accessRightToDavProp(3)).toBe('dav:read-write')
  })

  it('maps 2 (VIEW) → dav:read', () => {
    expect(accessRightToDavProp(2)).toBe('dav:read')
  })

  it('defaults to dav:read for unknown values (covered by default case)', () => {
    expect(accessRightToDavProp(999 as AccessRight)).toBe('dav:read')
  })
})

const baseCalendar: Calendar = {
  id: 'user1/cal1',
  name: 'My Calendar',
  description: '',
  color: { color: '#0062FF', dark: '#FFF' },
  link: '/calendars/user1/cal1.json',
  visibility: 'public',
  events: {},
  invite: [],
  owner: { emails: ['user1@example.com'] },
  access: { write: true } as any,
  delegated: true
}

describe('CalendarAccessRights', () => {
  const mockOnChange = vi.fn()
  const mockOnInvitesLoaded = vi.fn()

  beforeEach(() => vi.clearAllMocks())

  it('renders the grant access rights section', () => {
    renderWithProviders(
      <CalendarAccessRights
        calendar={baseCalendar}
        value={[]}
        onChange={mockOnChange}
        onInvitesLoaded={mockOnInvitesLoaded}
      />,
      { ...userState }
    )

    expect(
      screen.getByText('calendarPopover.access.grantAccessRights')
    ).toBeInTheDocument()
  })

  it('describes each right in the list and shows only its name once chosen', async () => {
    renderWithProviders(
      <CalendarAccessRights
        calendar={baseCalendar}
        value={[]}
        onChange={mockOnChange}
        onInvitesLoaded={mockOnInvitesLoaded}
      />,
      { ...userState }
    )

    const selector = screen.getByRole('combobox', {
      name: 'calendarPopover.access.newUserAccessRight'
    })
    expect(selector).toHaveTextContent(
      /^calendarPopover\.access\.viewAllEvents$/
    )

    fireEvent.mouseDown(selector)
    const listbox = await screen.findByRole('listbox')
    for (const [name, desc] of [
      ['viewAllEvents', 'readDesc'],
      ['editor', 'editorDesc'],
      ['administrator', 'adminDesc']
    ]) {
      const option = within(listbox).getByRole('option', {
        name: new RegExp(`calendarPopover\\.access\\.${name}`)
      })
      expect(option).toHaveTextContent(`calendar.rights.${desc}`)
    }

    fireEvent.click(
      within(listbox).getByRole('option', {
        name: /calendarPopover\.access\.editor/
      })
    )
    await waitFor(() =>
      expect(selector).toHaveTextContent(/^calendarPopover\.access\.editor$/)
    )
  })

  it('shows a list of users already passed in via value prop', () => {
    const users: UserWithAccess[] = [
      {
        openpaasId: 'user1',
        displayName: 'Alice',
        email: 'alice@example.com',
        accessRight: 2
      }
    ]

    renderWithProviders(
      <CalendarAccessRights
        calendar={baseCalendar}
        value={users}
        onChange={mockOnChange}
        onInvitesLoaded={mockOnInvitesLoaded}
      />
    )

    expect(screen.getByText('Alice')).toBeInTheDocument()
    expect(screen.getByText('alice@example.com')).toBeInTheDocument()
  })

  it('calls onChange with user removed when remove button is clicked', () => {
    const users: UserWithAccess[] = [
      {
        openpaasId: 'user1',
        displayName: 'Alice',
        email: 'alice@example.com',
        accessRight: 5
      }
    ]

    renderWithProviders(
      <CalendarAccessRights
        calendar={baseCalendar}
        value={users}
        onChange={mockOnChange}
        onInvitesLoaded={mockOnInvitesLoaded}
      />,
      { ...userState }
    )

    fireEvent.click(
      screen.getByLabelText('calendarPopover.access.removeUser(name=Alice)')
    )
    expect(mockOnChange).toHaveBeenCalledWith([])
  })

  it('names the remove button and the right selector of each row after its user', () => {
    const users: UserWithAccess[] = [
      {
        openpaasId: 'user1',
        displayName: 'Alice',
        email: 'alice@example.com',
        accessRight: 3
      },
      {
        openpaasId: 'user2',
        displayName: 'Bob',
        email: 'bob@example.com',
        accessRight: 2
      }
    ]

    renderWithProviders(
      <CalendarAccessRights
        calendar={baseCalendar}
        value={users}
        onChange={mockOnChange}
        onInvitesLoaded={mockOnInvitesLoaded}
      />,
      { ...userState }
    )

    expect(
      screen.getByRole('button', {
        name: 'calendarPopover.access.removeUser(name=Alice)'
      })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', {
        name: 'calendarPopover.access.removeUser(name=Bob)'
      })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('combobox', {
        name: 'calendarPopover.access.userAccessRight(name=Alice)'
      })
    ).toHaveTextContent('calendarPopover.access.editor')
    expect(
      screen.getByRole('combobox', {
        name: 'calendarPopover.access.userAccessRight(name=Bob)'
      })
    ).toHaveTextContent('calendarPopover.access.viewAllEvents')
    expect(
      screen.getByRole('combobox', {
        name: 'calendarPopover.access.newUserAccessRight'
      })
    ).toBeInTheDocument()
  })

  it('loads invited users from calendar.invite on mount', async () => {
    const calendarWithInvite: Calendar = {
      ...baseCalendar,
      invite: [
        {
          href: 'mailto:bob@example.com',
          principal: '/principals/users/bob123',
          access: 3,
          inviteStatus: 1
        }
      ]
    }

    ;(fetchUserById as Mock).mockResolvedValue({
      preferredEmail: 'bob@example.com',
      firstname: 'Bob',
      lastname: 'Smith',
      emails: ['bob@example.com']
    })

    renderWithProviders(
      <CalendarAccessRights
        calendar={calendarWithInvite}
        value={[]}
        onChange={mockOnChange}
        onInvitesLoaded={mockOnInvitesLoaded}
      />,
      { ...userState }
    )

    await waitFor(() => expect(fetchUserById).toHaveBeenCalledWith('bob123'))
    await waitFor(() =>
      expect(mockOnInvitesLoaded).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({
            email: 'bob@example.com',
            accessRight: 3
          })
        ]),
        []
      )
    )
  })

  it('reports as unresolved the invite entries where fetchUserById throws', async () => {
    const calendarWithInvite: Calendar = {
      ...baseCalendar,
      invite: [
        {
          href: 'mailto:ghost@example.com',
          principal: '/principals/users/ghost',
          access: 2,
          inviteStatus: 1
        }
      ]
    }

    ;(fetchUserById as Mock).mockRejectedValue(new Error('Not found'))

    renderWithProviders(
      <CalendarAccessRights
        calendar={calendarWithInvite}
        value={[]}
        onChange={mockOnChange}
        onInvitesLoaded={mockOnInvitesLoaded}
      />,
      { ...userState }
    )

    await waitFor(() =>
      expect(mockOnInvitesLoaded).toHaveBeenCalledWith(
        [],
        [{ id: 'ghost', access: 2 }]
      )
    )
  })

  it('shows a loading spinner while invite users are being fetched', async () => {
    const calendarWithInvite: Calendar = {
      ...baseCalendar,
      invite: [
        {
          href: 'mailto:carol@example.com',
          principal: '/principals/users/carol',
          access: 2,
          inviteStatus: 1
        }
      ]
    }

    // Never resolves during the assertion window
    ;(fetchUserById as Mock).mockImplementation(() => new Promise(() => {}))

    renderWithProviders(
      <CalendarAccessRights
        calendar={calendarWithInvite}
        value={[]}
        onChange={mockOnChange}
        onInvitesLoaded={mockOnInvitesLoaded}
      />,
      { ...userState }
    )

    expect(document.querySelector('[role="progressbar"]')).toBeInTheDocument()
  })

  it('displays the calendar owner information', () => {
    renderWithProviders(
      <CalendarAccessRights
        calendar={baseCalendar}
        value={[]}
        onChange={mockOnChange}
        onInvitesLoaded={mockOnInvitesLoaded}
      />,
      { ...userState }
    )

    expect(screen.getAllByText('user1@example.com').length).toBeGreaterThan(0)
    expect(screen.getByText('calendarPopover.access.owner')).toBeInTheDocument()
  })

  it('fetches and displays resource administrators for resource calendars', async () => {
    const resourceCalendar: any = {
      ...baseCalendar,
      owner: {
        _id: 'resource1',
        resource: true,
        emails: ['resource1@example.com'],
        administrators: [
          { id: 'admin1', access: 5 },
          { id: 'admin2' },
          { id: 'resource1' } // Owner shouldn't be loaded as an admin
        ]
      }
    }

    ;(fetchUserById as Mock).mockImplementation((id: string) => {
      if (id === 'admin1') {
        return Promise.resolve({
          preferredEmail: 'admin1@example.com',
          firstname: 'Admin',
          lastname: 'One'
        })
      }
      if (id === 'admin2') {
        return Promise.resolve({
          preferredEmail: 'admin2@example.com',
          firstname: 'Admin',
          lastname: 'Two'
        })
      }
      return Promise.resolve(null)
    })

    renderWithProviders(
      <CalendarAccessRights
        calendar={resourceCalendar}
        value={[]}
        onChange={mockOnChange}
        onInvitesLoaded={mockOnInvitesLoaded}
      />,
      { ...userState }
    )

    await waitFor(() => {
      expect(fetchUserById).toHaveBeenCalledWith('admin1')
      expect(fetchUserById).toHaveBeenCalledWith('admin2')
    })

    expect(fetchUserById).not.toHaveBeenCalledWith('resource1')

    expect(await screen.findByText('Admin One')).toBeInTheDocument()
    expect(screen.getByText('admin1@example.com')).toBeInTheDocument()
    expect(screen.getByText('Admin Two')).toBeInTheDocument()
    expect(screen.getByText('admin2@example.com')).toBeInTheDocument()
    expect(
      screen.getAllByText('calendarPopover.access.administrator')
    ).toHaveLength(2)
  })
})

const userState = {
  user: {
    userData: { openpaasId: 'user1', email: 'user1@example.com' }
  }
}

describe('AccessTab – conditional rendering of CalendarAccessRights', () => {
  const noop = vi.fn()

  afterEach(() => vi.clearAllMocks())

  it('shows CalendarAccessRights when the current user owns the calendar', () => {
    renderWithProviders(
      <AccessTab
        calendar={baseCalendar}
        usersWithAccess={[]}
        onUsersWithAccessChange={noop}
        onInvitesLoaded={noop}
      />,
      {
        ...userState,
        calendars: { list: { 'user1/cal1': baseCalendar } }
      }
    )

    expect(
      screen.getByText('calendarPopover.access.grantAccessRights')
    ).toBeInTheDocument()
  })

  it('hides CalendarAccessRights textfield for a non-owner without admin delegation', () => {
    const foreignCalendar: Calendar = {
      ...baseCalendar,
      id: 'otherUser/cal1',
      invite: []
    }

    renderWithProviders(
      <AccessTab
        calendar={foreignCalendar}
        usersWithAccess={[]}
        onUsersWithAccessChange={noop}
        onInvitesLoaded={noop}
      />,
      {
        ...userState,
        calendars: { list: { 'otherUser/cal1': foreignCalendar } }
      }
    )

    expect(screen.queryByText('peopleSearch.label')).not.toBeInTheDocument()
    expect(
      screen.getByText('calendarPopover.access.accessRights')
    ).toBeInTheDocument()
  })

  it('shows CalendarAccessRights when the user has access=5 (admin) delegation', () => {
    const delegatedCalendar: Calendar = {
      ...baseCalendar,
      id: 'otherUser/cal1',
      invite: [
        {
          href: 'mailto:user1@example.com',
          principal: '/principals/users/user1',
          access: 5,
          inviteStatus: 1
        }
      ]
    }

    renderWithProviders(
      <AccessTab
        calendar={delegatedCalendar}
        usersWithAccess={[]}
        onUsersWithAccessChange={noop}
        onInvitesLoaded={noop}
      />,
      {
        ...userState,
        calendars: { list: { 'otherUser/cal1': delegatedCalendar } }
      }
    )

    expect(
      screen.getByText('calendarPopover.access.grantAccessRights')
    ).toBeInTheDocument()
  })

  it('hides input to invite user for a team member without the administration right', () => {
    const teamCalendar: Calendar = {
      ...baseCalendar,
      id: 'team1/cal1',
      owner: { firstname: 'Engineering Team', emails: [], teamCalendar: true },
      invite: [
        {
          href: 'mailto:user1@example.com',
          principal: '/principals/users/user1',
          access: 3,
          inviteStatus: 1
        }
      ]
    }

    renderWithProviders(
      <AccessTab
        calendar={teamCalendar}
        usersWithAccess={[]}
        onUsersWithAccessChange={noop}
        onInvitesLoaded={noop}
      />,
      {
        ...userState,
        calendars: { list: { 'team1/cal1': teamCalendar } }
      }
    )

    expect(
      screen.queryByPlaceholderText('peopleSearch.label')
    ).not.toBeInTheDocument()
    expect(
      screen.getByText('calendarPopover.access.accessRights')
    ).toBeInTheDocument()
    expect(
      screen.queryByText('calendarPopover.access.owner')
    ).not.toBeInTheDocument()
  })

  it('shows input to invite user for a team member holding the administration right', () => {
    const teamCalendar: Calendar = {
      ...baseCalendar,
      id: 'team1/cal1',
      owner: { firstname: 'Engineering Team', emails: [], teamCalendar: true },
      invite: [
        {
          href: 'mailto:user1@example.com',
          principal: '/principals/users/user1',
          access: 5,
          inviteStatus: 1
        }
      ]
    }

    renderWithProviders(
      <AccessTab
        calendar={teamCalendar}
        usersWithAccess={[]}
        onUsersWithAccessChange={noop}
        onInvitesLoaded={noop}
      />,
      {
        ...userState,
        calendars: { list: { 'team1/cal1': teamCalendar } }
      }
    )

    expect(
      screen.getByText('calendarPopover.access.grantAccessRights')
    ).toBeInTheDocument()
    expect(
      screen.queryByText('calendarPopover.access.owner')
    ).not.toBeInTheDocument()
  })
})

const existingCalendar: Calendar = {
  id: 'user1/cal1',
  name: 'Existing Cal',
  description: 'Desc',
  color: { color: '#0062FF', dark: '#FFF' },
  link: '/calendars/user/cal1',
  visibility: 'public',
  events: {},
  invite: [],
  owner: { emails: ['user1@example.com'] }
}

describe('CalendarModal – updateDelegationCalendar integration', () => {
  const mockOnClose = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(eventThunks, 'patchCalendar').mockImplementation(
      mockThunkWithUnwrap()
    )
    vi.spyOn(eventThunks, 'patchACLCalendar').mockImplementation(
      mockThunkWithUnwrap()
    )
    vi.spyOn(delegationThunks, 'updateDelegationCalendar').mockImplementation(
      mockThunkWithUnwrap()
    )
    vi.spyOn(eventThunks, 'getCalendarsList').mockImplementation(
      mockThunkWithUnwrap()
    )
  })

  it('reloads the calendar list once the shares are saved so that the Access tab shows them', async () => {
    const calendarWithInvite: Calendar = {
      ...existingCalendar,
      invite: [
        {
          href: 'mailto:bob@example.com',
          principal: '/principals/users/bob123',
          access: 2,
          inviteStatus: 1
        }
      ]
    }
    ;(fetchUserById as Mock).mockResolvedValue({
      preferredEmail: 'bob@example.com',
      firstname: 'Bob',
      lastname: 'Smith',
      emails: ['bob@example.com']
    })

    renderWithProviders(
      <CalendarPopover
        open={true}
        onClose={mockOnClose}
        calendar={calendarWithInvite}
      />,
      {
        ...userState,
        calendars: { list: { 'user1/cal1': calendarWithInvite } }
      }
    )

    fireEvent.click(screen.getByRole('tab', { name: /access/i }))
    fireEvent.click(await screen.findByLabelText(/remove/i))
    fireEvent.click(screen.getByRole('button', { name: /save/i }))

    await waitFor(() =>
      expect(delegationThunks.updateDelegationCalendar).toHaveBeenCalled()
    )
    await waitFor(() => expect(eventThunks.getCalendarsList).toHaveBeenCalled())
    // the dialog has closed: the confirmation is shown outside of it
    expect(await screen.findByText('calendar.accessSaved')).toBeInTheDocument()
  })

  it('does NOT call updateDelegationCalendar when no users are added or removed', async () => {
    renderWithProviders(
      <CalendarPopover
        open={true}
        onClose={mockOnClose}
        calendar={existingCalendar}
      />,
      { ...userState, calendars: { list: { 'user1/cal1': existingCalendar } } }
    )

    fireEvent.click(screen.getByRole('button', { name: /save/i }))

    await waitFor(() => expect(mockOnClose).toHaveBeenCalled())

    expect(delegationThunks.updateDelegationCalendar).not.toHaveBeenCalled()
    expect(eventThunks.getCalendarsList).not.toHaveBeenCalled()
    expect(screen.queryByText('calendar.accessSaved')).not.toBeInTheDocument()
  })

  describe('sends only the changed sharees', () => {
    const invite = (id: string, access: AccessRight) => ({
      href: `mailto:${id}@example.com`,
      principal: `/principals/users/${id}`,
      access,
      inviteStatus: 1
    })
    const sharedWith = (...invites: ReturnType<typeof invite>[]): Calendar => ({
      ...existingCalendar,
      invite: invites
    })
    const sentShare = () =>
      (delegationThunks.updateDelegationCalendar as unknown as Mock).mock
        .calls[0][0].share

    const makeAliceAnEditor = async () => {
      const selector = await screen.findByRole('combobox', {
        name: 'calendarPopover.access.userAccessRight(name=alice@example.com)'
      })
      fireEvent.mouseDown(selector)
      fireEvent.click(
        within(await screen.findByRole('listbox')).getByRole('option', {
          name: /calendarPopover\.access\.editor/
        })
      )
    }

    const renderModal = (calendar: Calendar) =>
      renderWithProviders(
        <CalendarPopover
          open={true}
          onClose={mockOnClose}
          calendar={calendar}
        />,
        { ...userState, calendars: { list: { 'user1/cal1': calendar } } }
      )

    beforeEach(() => {
      ;(fetchUserById as Mock).mockImplementation((id: string) =>
        Promise.resolve({ preferredEmail: `${id}@example.com` })
      )
    })

    it('does not send the sharees left untouched in the dialog', async () => {
      renderModal(sharedWith(invite('alice', 2), invite('bob', 3)))

      fireEvent.click(screen.getByRole('tab', { name: /access/i }))
      await makeAliceAnEditor()
      fireEvent.click(screen.getByRole('button', { name: /save/i }))

      await waitFor(() =>
        expect(delegationThunks.updateDelegationCalendar).toHaveBeenCalled()
      )
      expect(sentShare()).toEqual({
        set: [
          { 'dav:href': 'mailto:alice@example.com', 'dav:read-write': true }
        ],
        remove: []
      })
    })

    it('does not grant again a share revoked while the dialog is open', async () => {
      const { rerender } = renderModal(
        sharedWith(invite('alice', 2), invite('bob', 3), invite('carol', 2))
      )
      fireEvent.click(screen.getByRole('tab', { name: /access/i }))
      const bobRow = {
        name: 'calendarPopover.access.userAccessRight(name=bob@example.com)'
      }
      expect(await screen.findByRole('combobox', bobRow)).toBeInTheDocument()
      // edits made before the reload: they are kept by it
      await makeAliceAnEditor()
      fireEvent.click(
        screen.getByLabelText(
          'calendarPopover.access.removeUser(name=carol@example.com)'
        )
      )

      rerender(
        <CalendarPopover
          open={true}
          onClose={mockOnClose}
          calendar={sharedWith(invite('alice', 2), invite('carol', 2))}
        />
      )
      await waitFor(() =>
        expect(screen.queryByRole('combobox', bobRow)).not.toBeInTheDocument()
      )
      expect(
        screen.queryByLabelText(
          'calendarPopover.access.removeUser(name=carol@example.com)'
        )
      ).not.toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: /save/i }))

      await waitFor(() =>
        expect(delegationThunks.updateDelegationCalendar).toHaveBeenCalled()
      )
      expect(sentShare()).toEqual({
        set: [
          { 'dav:href': 'mailto:alice@example.com', 'dav:read-write': true }
        ],
        remove: [{ 'dav:href': 'mailto:carol@example.com' }]
      })
    })

    it('still saves the removal of a sharee whose lookup fails on a reload', async () => {
      const { rerender } = renderModal(
        sharedWith(invite('alice', 2), invite('bob', 3))
      )
      fireEvent.click(screen.getByRole('tab', { name: /access/i }))
      fireEvent.click(
        await screen.findByLabelText(
          'calendarPopover.access.removeUser(name=bob@example.com)'
        )
      )
      ;(fetchUserById as Mock).mockImplementation((id: string) =>
        id === 'bob'
          ? Promise.reject(new Error('directory unavailable'))
          : Promise.resolve({ preferredEmail: `${id}@example.com` })
      )

      rerender(
        <CalendarPopover
          open={true}
          onClose={mockOnClose}
          calendar={sharedWith(invite('alice', 2), invite('bob', 3))}
        />
      )
      await waitFor(() => expect(fetchUserById).toHaveBeenCalledTimes(4))
      fireEvent.click(screen.getByRole('button', { name: /save/i }))

      await waitFor(() =>
        expect(delegationThunks.updateDelegationCalendar).toHaveBeenCalled()
      )
      expect(sentShare()).toEqual({
        set: [],
        remove: [{ 'dav:href': 'mailto:bob@example.com' }]
      })
    })
  })
})

describe('CalendarModal – cancel button', () => {
  const mockOnClose = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(delegationThunks, 'updateDelegationCalendar').mockImplementation(
      mockThunkWithUnwrap()
    )
    vi.spyOn(eventThunks, 'patchCalendar').mockImplementation(
      mockThunkWithUnwrap()
    )
  })

  it('calls onClose without saving when Cancel is clicked', async () => {
    renderWithProviders(
      <CalendarPopover
        open={true}
        onClose={mockOnClose}
        calendar={existingCalendar}
      />,
      { ...userState }
    )

    fireEvent.click(screen.getByRole('button', { name: /cancel/i }))

    await waitFor(() => expect(mockOnClose).toHaveBeenCalled())
    expect(delegationThunks.updateDelegationCalendar).not.toHaveBeenCalled()
    expect(eventThunks.patchCalendar).not.toHaveBeenCalled()
  })
})
