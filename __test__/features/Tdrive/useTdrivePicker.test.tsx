import { renderHook, waitFor, act } from '@testing-library/react'
import {
  makeIntentFetch,
  useTdrivePicker
} from '@common/features/Tdrive/hooks/useTdrivePicker'
import type { Sdk } from '@linagora/twake-sdk'
import { Provider } from 'react-redux'
import { setupStore } from '@common/app/store'
import React, { PropsWithChildren } from 'react'

// Mock cozy-interapp
// Like cozy-interapp, create() returns the intent creation request promise
// and stop() is attached to the promise returned by start()
const mockStart = vi.fn()
const mockStop = vi.fn()
const withStart = (creation: Promise<unknown>): Promise<unknown> =>
  Object.assign(creation, {
    start: (...args: unknown[]) =>
      Object.assign(mockStart(...args), { stop: mockStop })
  })
const mockCreate = vi.fn()

vi.mock('cozy-interapp', () => ({
  default: vi.fn().mockImplementation(function () {
    return { create: mockCreate }
  })
}))

vi.mock('twake-i18n', () => ({
  useI18n: () => ({
    t: (key: string) => key
  })
}))

const mockEnsureSdkSignedIn = vi.fn()

vi.mock('@common/utils/sdkSession', () => ({
  ensureSdkSignedIn: (...args: unknown[]): unknown =>
    mockEnsureSdkSignedIn(...args)
}))

describe('useTdrivePicker', () => {
  const createWrapper = (preloadedState = {}) => {
    const store = setupStore(preloadedState)
    return function Wrapper({ children }: PropsWithChildren) {
      return React.createElement(Provider, { store }, children)
    }
  }

  const defaultUserState = {
    user: {
      userData: {
        email: 'alice@example.com',
        workplaceFqdn: 'drive.example.com'
      },
      organiserData: {},
      tokens: { id_token: 'user-id-token' }
    }
  }

  const mountContainer = (result: {
    current: ReturnType<typeof useTdrivePicker>
  }): void => {
    Object.defineProperty(result.current.containerRef, 'current', {
      value: document.createElement('div'),
      writable: true,
      configurable: true
    })
  }

  beforeEach(() => {
    vi.clearAllMocks()
    mockEnsureSdkSignedIn.mockResolvedValue({ status: 'ready' })
    mockCreate.mockImplementation(() => withStart(Promise.resolve({})))
    // Default: start() calls onReadyToUse then resolves with a file
    mockStart.mockImplementation((_container, { onReadyToUse } = {}) => {
      onReadyToUse?.()
      return Promise.resolve({
        id: 'file-1',
        name: 'document.pdf',
        url: 'https://drive.example.com/doc'
      })
    })
  })

  it('initializes with closed state', () => {
    const { result } = renderHook(
      () => useTdrivePicker({ onFilesSelected: vi.fn() }),
      { wrapper: createWrapper() }
    )

    expect(result.current.isOpen).toBe(false)
  })

  it('opens picker using cozy-interapp', async () => {
    // Don't resolve start() yet so we can assert isOpen while it's open
    let resolveStart!: (value: unknown) => void
    mockStart.mockImplementation((_container, { onReadyToUse } = {}) => {
      onReadyToUse?.()
      return new Promise(resolve => {
        resolveStart = resolve
      })
    })

    const { result } = renderHook(
      () => useTdrivePicker({ onFilesSelected: vi.fn() }),
      { wrapper: createWrapper(defaultUserState) }
    )

    // Don't await — let it hang while the picker is open
    mountContainer(result)
    act(() => {
      void result.current.openPicker()
    })

    await waitFor(() => expect(result.current.isOpen).toBe(true))

    expect(mockEnsureSdkSignedIn).toHaveBeenCalledWith(
      'https://drive.example.com',
      'user-id-token'
    )

    expect(mockCreate).toHaveBeenCalledWith(
      'PICK',
      'io.cozy.files',
      {
        multiple: true,
        sharingLink: { label: 'tdrive.addAsAttachment' },
        downloadLink: null,
        displayCloseButton: true
      },
      ['GET']
    )

    expect(mockStart).toHaveBeenCalledWith(
      expect.any(HTMLElement),
      expect.objectContaining({
        onReadyToUse: expect.any(Function)
      })
    )

    // Resolve and let it close
    act(() =>
      resolveStart({
        id: 'file-1',
        name: 'doc.pdf',
        url: 'https://drive.example.com/doc'
      })
    )
    await waitFor(() => expect(result.current.isOpen).toBe(false))
  })

  it("does not open without the user's platform", async () => {
    const { result } = renderHook(
      () => useTdrivePicker({ onFilesSelected: vi.fn() }),
      { wrapper: createWrapper() }
    )

    await act(async () => {
      await result.current.openPicker()
    })

    expect(result.current.isOpen).toBe(false)
    expect(mockEnsureSdkSignedIn).not.toHaveBeenCalled()
    expect(mockCreate).not.toHaveBeenCalled()
  })

  it('does not open when idToken is missing', async () => {
    const { result } = renderHook(
      () => useTdrivePicker({ onFilesSelected: vi.fn() }),
      {
        wrapper: createWrapper({
          user: {
            userData: {
              email: 'alice@example.com',
              workplaceFqdn: 'drive.example.com'
            },
            organiserData: {},
            tokens: {}
          }
        })
      }
    )

    await act(async () => {
      await result.current.openPicker()
    })

    expect(result.current.isOpen).toBe(false)
    expect(mockEnsureSdkSignedIn).not.toHaveBeenCalled()
  })

  it('handles API errors gracefully', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    mockEnsureSdkSignedIn.mockRejectedValue(new Error('API Error'))

    const { result } = renderHook(
      () => useTdrivePicker({ onFilesSelected: vi.fn() }),
      {
        wrapper: createWrapper({
          user: {
            userData: {
              email: 'alice@example.com',
              workplaceFqdn: 'drive.example.com'
            },
            organiserData: {},
            tokens: { id_token: 'token' }
          }
        })
      }
    )

    mountContainer(result)
    await act(async () => {
      await result.current.openPicker()
    })

    expect(result.current.isOpen).toBe(false)
    expect(result.current.openPickerError).toBe('tdrivePickerFailed')

    act(() => {
      result.current.dismissOpenPickerError()
    })
    expect(result.current.openPickerError).toBeNull()
  })

  it('calls onFilesSelected with file from intent result', async () => {
    const onFilesSelected = vi.fn()

    mockStart.mockImplementation((_container, { onReadyToUse } = {}) => {
      onReadyToUse?.()
      return Promise.resolve({
        id: 'file-123',
        name: 'test-document.pdf',
        url: 'https://drive.example.com/file-123',
        sharingLink: 'https://drive.example.com/file-123'
      })
    })

    const { result } = renderHook(() => useTdrivePicker({ onFilesSelected }), {
      wrapper: createWrapper({
        user: {
          userData: {
            email: 'alice@example.com',
            workplaceFqdn: 'drive.example.com'
          },
          organiserData: {},
          tokens: { id_token: 'token' }
        }
      })
    })

    mountContainer(result)
    await act(async () => {
      await result.current.openPicker()
    })

    expect(onFilesSelected).toHaveBeenCalledWith([
      {
        id: 'file-123',
        name: 'test-document.pdf',
        url: 'https://drive.example.com/file-123',
        type: 'sharingLink',
        mimeType: null
      }
    ])

    expect(result.current.isOpen).toBe(false)
  })

  it('has the picker enforce the size limits', async () => {
    const { result } = renderHook(
      () =>
        useTdrivePicker({
          onFilesSelected: vi.fn(),
          limits: { maxFileSize: 1000, availableSize: 5000 }
        }),
      { wrapper: createWrapper(defaultUserState) }
    )

    mountContainer(result)
    await act(async () => {
      await result.current.openPicker()
    })

    expect(mockCreate).toHaveBeenCalledWith(
      'PICK',
      'io.cozy.files',
      expect.objectContaining({
        sharingLink: {
          label: 'tdrive.addAsAttachment',
          maxFileSize: 1000,
          availableSize: 5000
        }
      }),
      ['GET']
    )
  })

  it('keeps the size of the picked files', async () => {
    const onFilesSelected = vi.fn()
    mockStart.mockImplementation((_container, { onReadyToUse } = {}) => {
      onReadyToUse?.()
      return Promise.resolve([
        {
          id: 'file-123',
          name: 'report.pdf',
          size: 4096,
          mimeType: 'application/pdf',
          sharingLink: 'https://drive.example.com/file-123'
        }
      ])
    })

    const { result } = renderHook(() => useTdrivePicker({ onFilesSelected }), {
      wrapper: createWrapper(defaultUserState)
    })

    mountContainer(result)
    await act(async () => {
      await result.current.openPicker()
    })

    expect(onFilesSelected).toHaveBeenCalledWith([
      {
        id: 'file-123',
        name: 'report.pdf',
        url: 'https://drive.example.com/file-123',
        type: 'sharingLink',
        mimeType: 'application/pdf',
        size: 4096
      }
    ])
  })

  it('closes picker and resets state', async () => {
    // start() calls onReadyToUse but never resolves — simulates picker staying open
    mockStart.mockImplementation((_container, { onReadyToUse } = {}) => {
      onReadyToUse?.()
      return new Promise(() => {})
    })

    const { result } = renderHook(
      () => useTdrivePicker({ onFilesSelected: vi.fn() }),
      { wrapper: createWrapper(defaultUserState) }
    )

    mountContainer(result)
    act(() => {
      void result.current.openPicker()
    })
    await waitFor(() => expect(result.current.isOpen).toBe(true))

    act(() => {
      result.current.closePicker()
    })
    expect(result.current.isOpen).toBe(false)
    expect(mockStop).toHaveBeenCalledTimes(1)
  })

  it('stops the started intent on unmount', async () => {
    mockStart.mockImplementation((_container, { onReadyToUse } = {}) => {
      onReadyToUse?.()
      return new Promise(() => {})
    })

    const { result, unmount } = renderHook(
      () => useTdrivePicker({ onFilesSelected: vi.fn() }),
      { wrapper: createWrapper(defaultUserState) }
    )

    mountContainer(result)
    act(() => {
      void result.current.openPicker()
    })
    await waitFor(() => expect(mockStart).toHaveBeenCalled())

    unmount()

    expect(mockStop).toHaveBeenCalledTimes(1)
  })

  it('settles openPicker when the picker is closed', async () => {
    mockStart.mockImplementation((_container, { onReadyToUse } = {}) => {
      onReadyToUse?.()
      return new Promise(() => {})
    })

    const onFilesSelected = vi.fn()
    const { result } = renderHook(() => useTdrivePicker({ onFilesSelected }), {
      wrapper: createWrapper(defaultUserState)
    })

    mountContainer(result)
    let openPickerSettled = false
    act(() => {
      void result.current.openPicker().then(() => {
        openPickerSettled = true
      })
    })
    await waitFor(() => expect(mockStart).toHaveBeenCalled())

    act(() => {
      result.current.closePicker()
    })

    await waitFor(() => expect(openPickerSettled).toBe(true))
    expect(onFilesSelected).not.toHaveBeenCalled()
  })

  it('stops the intent once created when closed during its creation', async () => {
    let completeCreation!: (intent: unknown) => void
    mockCreate.mockImplementation(() =>
      withStart(
        new Promise(resolve => {
          completeCreation = resolve
        })
      )
    )
    mockStart.mockImplementation(() => new Promise(() => {}))

    const { result } = renderHook(
      () => useTdrivePicker({ onFilesSelected: vi.fn() }),
      { wrapper: createWrapper(defaultUserState) }
    )

    mountContainer(result)
    act(() => {
      void result.current.openPicker()
    })
    await waitFor(() => expect(mockStart).toHaveBeenCalled())

    act(() => {
      result.current.closePicker()
    })
    mockStop.mockClear()

    await act(async () => {
      completeCreation({})
    })

    expect(mockStop).toHaveBeenCalledTimes(1)
  })

  describe('when the picker never becomes ready', () => {
    beforeEach(() => {
      vi.useFakeTimers()
      vi.spyOn(console, 'error').mockImplementation(() => {})
      mockStart.mockImplementation(() => new Promise(() => {}))
    })

    afterEach(() => {
      vi.useRealTimers()
    })

    it('reports the failure and stops the intent', async () => {
      const { result } = renderHook(
        () => useTdrivePicker({ onFilesSelected: vi.fn() }),
        { wrapper: createWrapper(defaultUserState) }
      )

      mountContainer(result)
      act(() => {
        void result.current.openPicker()
      })
      await act(async () => {
        await vi.advanceTimersByTimeAsync(30000)
      })

      expect(result.current.isOpen).toBe(false)
      expect(result.current.openPickerError).toBe('tdrivePickerFailed')
      expect(mockStop).toHaveBeenCalledTimes(1)
    })

    it('does not fail a picker that became ready', async () => {
      mockStart.mockImplementation((_container, { onReadyToUse } = {}) => {
        onReadyToUse?.()
        return new Promise(() => {})
      })

      const { result } = renderHook(
        () => useTdrivePicker({ onFilesSelected: vi.fn() }),
        { wrapper: createWrapper(defaultUserState) }
      )

      mountContainer(result)
      act(() => {
        void result.current.openPicker()
      })
      await act(async () => {
        await vi.advanceTimersByTimeAsync(60000)
      })

      expect(result.current.isOpen).toBe(true)
      expect(result.current.openPickerError).toBeNull()
      expect(mockStop).not.toHaveBeenCalled()
    })
  })
})

describe('useTdrivePicker, loaded ahead', () => {
  const createWrapper = () => {
    const store = setupStore({
      user: {
        userData: {
          email: 'alice@example.com',
          workplaceFqdn: 'drive.example.com'
        },
        organiserData: {},
        tokens: { id_token: 'user-id-token' }
      }
    })
    return function Wrapper({ children }: PropsWithChildren) {
      return React.createElement(Provider, { store }, children)
    }
  }

  // The intents started, in order, each settled by the test
  let started: {
    options: { focus?: boolean; onReadyToUse?: () => void }
    resolve: (result: unknown) => void
    reject: (error: unknown) => void
  }[]

  const renderPicker = (
    props: Parameters<typeof useTdrivePicker>[0] = {
      onFilesSelected: vi.fn()
    }
  ) =>
    renderHook(
      (current: Parameters<typeof useTdrivePicker>[0]) =>
        useTdrivePicker(current),
      { wrapper: createWrapper(), initialProps: props }
    )

  const attach = async (result: {
    current: ReturnType<typeof useTdrivePicker>
  }): Promise<HTMLDivElement> => {
    const container = document.createElement('div')
    act(() => result.current.attachContainer(container))
    await waitFor(() => expect(started).toHaveLength(1))
    return container
  }

  beforeEach(() => {
    vi.clearAllMocks()
    started = []
    mockEnsureSdkSignedIn.mockResolvedValue({ status: 'ready' })
    mockCreate.mockImplementation(() => withStart(Promise.resolve({})))
    mockStart.mockImplementation((_container, options = {}) => {
      return new Promise((resolve, reject) => {
        started.push({ options, resolve, reject })
      })
    })
  })

  it('loads the picker hidden, without the focus, once its container is mounted', async () => {
    const { result } = renderPicker()

    expect(mockCreate).not.toHaveBeenCalled()
    const container = await attach(result)

    expect(mockStart).toHaveBeenCalledWith(
      container,
      expect.objectContaining({ focus: false })
    )
    expect(result.current.isOpen).toBe(false)
  })

  it('shows the picker loaded ahead on click, and loads the next one once done', async () => {
    const onFilesSelected = vi.fn()
    const { result } = renderPicker({ onFilesSelected })
    await attach(result)

    act(() => {
      void result.current.openPicker()
    })
    await waitFor(() => expect(result.current.isOpen).toBe(true))
    expect(mockCreate).toHaveBeenCalledTimes(1)

    act(() =>
      started[0].resolve({
        id: 'file-1',
        name: 'doc.pdf',
        url: 'https://drive.example.com/doc'
      })
    )

    await waitFor(() => expect(result.current.isOpen).toBe(false))
    expect(onFilesSelected).toHaveBeenCalledWith([
      expect.objectContaining({ id: 'file-1' })
    ])
    await waitFor(() => expect(started).toHaveLength(2))
    expect(started[1].options.focus).toBe(false)
  })

  it('tells the dialog at once that a picker loaded ahead is ready', async () => {
    const { result } = renderPicker()
    await attach(result)
    act(() => started[0].options.onReadyToUse?.())

    const onReady = vi.fn()
    act(() => result.current.onReadyToUse(onReady))

    expect(onReady).toHaveBeenCalledTimes(1)
  })

  it('loads the picker again when its limits change while hidden', async () => {
    const onFilesSelected = vi.fn()
    const { result, rerender } = renderPicker({ onFilesSelected })
    await attach(result)

    rerender({ onFilesSelected, limits: { availableSize: 1000 } })

    await waitFor(() => expect(started).toHaveLength(2))
    expect(mockStop).toHaveBeenCalledTimes(1)
    expect(mockCreate).toHaveBeenLastCalledWith(
      'PICK',
      'io.cozy.files',
      expect.objectContaining({
        sharingLink: { label: 'tdrive.addAsAttachment', availableSize: 1000 }
      }),
      ['GET']
    )
  })

  it('does not load again a picker that failed hidden, until the click', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { result } = renderPicker()
    await attach(result)

    await act(async () => {
      started[0].reject(new Error('frame refused'))
    })
    expect(result.current.openPickerError).toBeNull()
    expect(started).toHaveLength(1)

    act(() => {
      void result.current.openPicker()
    })

    await waitFor(() => expect(started).toHaveLength(2))
    expect(started[1].options.focus).toBe(true)
    expect(result.current.isOpen).toBe(true)
  })

  it('gives the focus to a picker loaded ahead that the user opened before its frame came', async () => {
    let signIn!: (sdk: unknown) => void
    mockEnsureSdkSignedIn.mockImplementation(
      () =>
        new Promise(resolve => {
          signIn = resolve
        })
    )
    const { result } = renderPicker()
    act(() => result.current.attachContainer(document.createElement('div')))
    await waitFor(() => expect(mockEnsureSdkSignedIn).toHaveBeenCalled())

    act(() => {
      void result.current.openPicker()
    })
    await act(async () => {
      signIn({ status: 'ready' })
    })

    await waitFor(() => expect(started).toHaveLength(1))
    expect(started[0].options.focus).toBe(true)
    expect(mockEnsureSdkSignedIn).toHaveBeenCalledTimes(1)
  })

  it('stops the picker loaded ahead when its container goes', async () => {
    const { result } = renderPicker()
    await attach(result)

    act(() => result.current.attachContainer(null))

    expect(mockStop).toHaveBeenCalledTimes(1)
  })
})

describe('makeIntentFetch', () => {
  it('sends the intent requests through the SDK client', async () => {
    const fetchJSON = vi.fn().mockResolvedValue({ data: { id: 'intent-1' } })
    const intentFetch = makeIntentFetch({ fetchJSON } as unknown as Sdk)

    const response = await intentFetch('POST', '/intents', {
      data: { type: 'io.cozy.intents' }
    })

    expect(response).toEqual({ data: { id: 'intent-1' } })
    expect(fetchJSON).toHaveBeenCalledWith(
      '/intents?force_session_id=true',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: { type: 'io.cozy.intents' } })
      })
    )
  })

  it('asks for a session code only when creating the intent', async () => {
    const fetchJSON = vi.fn().mockResolvedValue({})
    const intentFetch = makeIntentFetch({ fetchJSON } as unknown as Sdk)

    await intentFetch('POST', '/intents/intent-1/permissions', {})

    expect(fetchJSON).toHaveBeenCalledWith(
      '/intents/intent-1/permissions',
      expect.objectContaining({ method: 'POST' })
    )
  })

  it('sends no body without one', async () => {
    const fetchJSON = vi.fn().mockResolvedValue({})
    const intentFetch = makeIntentFetch({ fetchJSON } as unknown as Sdk)

    await intentFetch('GET', '/intents/intent-1')

    expect(fetchJSON).toHaveBeenCalledWith(
      '/intents/intent-1',
      expect.objectContaining({ method: 'GET', body: undefined })
    )
  })
})
