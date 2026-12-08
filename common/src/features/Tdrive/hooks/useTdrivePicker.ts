import { useAppSelector } from '@common/app/hooks'
import { selectPlatformURL } from '@common/app/selectors/selectPlatformURL'
import { ensureSdkSignedIn } from '@common/utils/sdkSession'
import type { Sdk } from '@linagora/twake-sdk'
import Intents from 'cozy-interapp'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useI18n } from 'twake-i18n'
import type { DrivePickLimits } from '../helpers/drivePickLimits'
import { TdriveFile } from '../types'

const INTENT_REQUEST_TIMEOUT_MS = 30000
const PICKER_READY_TIMEOUT_MS = 30000

// cozy-interapp always creates the intent on this fixed path.
const INTENT_CREATION_PATH = '/intents'

// Asks the stack to add a session code to the service URL, which signs the
// picker frame in to the Drive: without it, a browser with no Drive session
// gets the Drive login page, which cannot be framed.
const withSessionCode = (method: string, path: string): string =>
  method === 'POST' && path === INTENT_CREATION_PATH
    ? `${INTENT_CREATION_PATH}?force_session_id=true`
    : path

/**
 * The fetch cozy-interapp sends its intent requests with: the SDK client signs
 * them with its token, and refreshes the token once on a 401.
 */
export const makeIntentFetch =
  (sdk: Sdk) =>
  (method: string, path: string, body?: unknown): Promise<unknown> =>
    sdk.fetchJSON(withSessionCode(method, path), {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(INTENT_REQUEST_TIMEOUT_MS)
    })

interface UseTdrivePickerReturn {
  isOpen: boolean
  containerRef: React.RefObject<HTMLDivElement | null>
  // The ref of the picker's container: once it is mounted, the picker loads
  // in it, hidden, so that it shows at once when the user opens it
  attachContainer: (container: HTMLDivElement | null) => void
  openPickerError: string | null
  openPicker: () => Promise<void>
  closePicker: () => void
  dismissOpenPickerError: () => void
  onReadyToUse: (callback: () => void) => void
}

interface UseTdrivePickerProps {
  onFilesSelected: (files: TdriveFile[]) => void
  limits?: DrivePickLimits
}

function convertSingleResult(doc: Record<string, unknown>): TdriveFile | null {
  const str = (v: unknown): string | undefined =>
    typeof v === 'string' && v.length > 0 ? v : undefined

  const id = str(doc.id) ?? str(doc._id) ?? str(doc.file_id)
  const name = str(doc.name) ?? str(doc.filename) ?? 'Unnamed'
  const url = str(doc.url) ?? str(doc.sharingLink)

  if (!id || !url) return null

  const size =
    typeof doc.size === 'number' && Number.isFinite(doc.size) && doc.size > 0
      ? doc.size
      : undefined

  return {
    id,
    name,
    url,
    type: 'sharingLink',
    mimeType: str(doc.mimeType) ?? null,
    ...(size === undefined ? {} : { size })
  }
}

function convertIntentResultToFiles(result: unknown): TdriveFile[] {
  if (!result || typeof result !== 'object') return []

  if (Array.isArray(result)) {
    return result
      .map(doc => convertSingleResult(doc as Record<string, unknown>))
      .filter((f): f is TdriveFile => f !== null)
  }

  const single = convertSingleResult(result as Record<string, unknown>)
  return single ? [single] : []
}

interface ReadyDeadline {
  expired: Promise<never>
  clear: () => void
}

// Fails a picker that never becomes ready, e.g. a frame the browser refused
// to display, instead of letting it load forever.
function createReadyDeadline(onExpired: () => void): ReadyDeadline {
  let timer: ReturnType<typeof setTimeout> | undefined
  const expired = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      onExpired()
      reject(new Error('Tdrive picker did not become ready in time'))
    }, PICKER_READY_TIMEOUT_MS)
  })
  return { expired, clear: () => clearTimeout(timer) }
}

const limitsKeyOf = (limits: DrivePickLimits): string =>
  JSON.stringify([limits.maxFileSize ?? null, limits.availableSize ?? null])

/**
 * One picker framed in the container, from the creation of its intent to its
 * result: loaded hidden ahead of the click, or at the click
 */
interface PickerSession {
  limitsKey: string
  isReady: boolean
  // Opened by the user: its outcome is theirs
  inUse: boolean
  // Whether its frame takes the focus once inserted: a picker loaded ahead
  // must not take the focus of the form, unless the user opened it first
  wantsFocus: boolean
  stopped: boolean
  // The files picked, [] when the picker was cancelled, null once stopped;
  // rejects when the picker fails
  outcome: Promise<TdriveFile[] | null>
  stop: () => void
}

interface StartPickerSessionOptions {
  platformURL: string
  idToken: string
  getContainer: () => HTMLElement | null
  limits: DrivePickLimits
  focus: boolean
  onReady: () => void
  t: (key: string) => string
}

function startPickerSession({
  platformURL,
  idToken,
  getContainer,
  limits,
  focus,
  onReady,
  t
}: StartPickerSessionOptions): PickerSession {
  let stopIntent: (() => void) | null = null
  let resolveStopped!: () => void
  // A stopped intent never settles: stopping ends the wait.
  const whenStopped = new Promise<null>(resolve => {
    resolveStopped = (): void => resolve(null)
  })

  const session: PickerSession = {
    limitsKey: limitsKeyOf(limits),
    isReady: false,
    inUse: false,
    wantsFocus: focus,
    stopped: false,
    outcome: whenStopped,
    stop: () => {
      if (session.stopped) return
      session.stopped = true
      stopIntent?.()
      resolveStopped()
    }
  }

  const run = async (): Promise<TdriveFile[] | null> => {
    const sdk = await ensureSdkSignedIn(platformURL, idToken)
    if (session.stopped) return null

    const intent = new Intents({ fetch: makeIntentFetch(sdk) }).create(
      'PICK',
      'io.cozy.files',
      {
        multiple: true,
        // The picker disables its button for a selection over the limits
        sharingLink: { label: t('tdrive.addAsAttachment'), ...limits },
        downloadLink: null,
        displayCloseButton: true
      },
      ['GET']
    )

    const container = getContainer()
    if (!container) {
      throw new Error('Picker container is not mounted')
    }

    const readyDeadline = createReadyDeadline(() => stopIntent?.())
    const started = intent.start(container, {
      focus: session.wantsFocus,
      onReadyToUse: () => {
        readyDeadline.clear()
        session.isReady = true
        onReady()
      }
    })
    stopIntent = (): void => started.stop()

    // stop() is a no-op until the intent creation request completes: stop
    // again once it has, in case the session got stopped meanwhile.
    // A failed creation request is reported by start(): nothing to stop then.
    intent
      .then(() => {
        if (session.stopped) started.stop()
        return
      })
      .catch(() => undefined)

    try {
      const result = await Promise.race([
        started,
        whenStopped,
        readyDeadline.expired
      ])
      return session.stopped ? null : convertIntentResultToFiles(result)
    } finally {
      readyDeadline.clear()
    }
  }

  session.outcome = Promise.race([run(), whenStopped])
  return session
}

const NO_LIMITS: DrivePickLimits = {}

export function useTdrivePicker({
  onFilesSelected,
  limits = NO_LIMITS
}: UseTdrivePickerProps): UseTdrivePickerReturn {
  const { t } = useI18n()
  const [isOpen, setIsOpen] = useState(false)
  const [openPickerError, setOpenPickerError] = useState<string | null>(null)

  const platformURL = useAppSelector(selectPlatformURL)
  const idToken = useAppSelector(state => state.user.tokens?.id_token)

  const containerRef = useRef<HTMLDivElement>(null)
  const [preloadContainer, setPreloadContainer] =
    useState<HTMLDivElement | null>(null)
  const sessionRef = useRef<PickerSession | null>(null)
  const readyCallbackRef = useRef<(() => void) | null>(null)
  // The limits a picker loaded ahead ended with, hidden: none is loaded ahead
  // again for them until the user opens one, so a failing Drive is not
  // loaded in a loop
  const endedPreloadKeyRef = useRef<string | null>(null)

  const notifyReady = useCallback(() => readyCallbackRef.current?.(), [])

  // Loads the picker, hidden, in its mounted container, and again for new
  // limits or once the user is done with the one they opened
  useEffect(() => {
    if (isOpen || !preloadContainer || !platformURL || !idToken) return

    const key = limitsKeyOf(limits)
    const current = sessionRef.current
    // The picker the user opened keeps its limits: the next one loads with
    // the new ones once it is closed
    if (current?.inUse) return
    if (current?.limitsKey === key) return
    current?.stop()
    sessionRef.current = null
    if (endedPreloadKeyRef.current === key) return

    const session = startPickerSession({
      platformURL,
      idToken,
      getContainer: () => containerRef.current,
      limits,
      focus: false,
      onReady: notifyReady,
      t
    })
    sessionRef.current = session

    const endHidden = (error?: unknown): void => {
      if (session.inUse || sessionRef.current !== session) return
      sessionRef.current = null
      endedPreloadKeyRef.current = key
      if (error) console.warn('Tdrive picker failed to load ahead:', error)
    }
    void session.outcome.then(() => endHidden(), endHidden)
  }, [isOpen, preloadContainer, platformURL, idToken, limits, notifyReady, t])

  const attachContainer = useCallback((container: HTMLDivElement | null) => {
    containerRef.current = container
    setPreloadContainer(container)
    const session = sessionRef.current
    if (!container && session && !session.inUse) {
      session.stop()
      sessionRef.current = null
    }
  }, [])

  const onReadyToUse = useCallback((callback: () => void) => {
    readyCallbackRef.current = callback
    if (sessionRef.current?.isReady) callback()
  }, [])

  const openPicker = useCallback(async () => {
    setOpenPickerError(null)

    const validationError =
      (isOpen && 'alreadyOpen') ||
      (!platformURL && 'tdriveUrlNotConfigured') ||
      (!idToken && 'tdriveTokenUnavailable') ||
      null

    if (validationError) {
      if (validationError !== 'alreadyOpen') {
        setOpenPickerError(validationError)
      }
      return
    }

    const session =
      sessionRef.current ??
      startPickerSession({
        platformURL: platformURL as string,
        idToken: idToken as string,
        getContainer: () => containerRef.current,
        limits,
        focus: true,
        onReady: notifyReady,
        t
      })
    sessionRef.current = session
    session.inUse = true
    // A picker opened before its frame is inserted takes the focus with it:
    // the dialog gives it to a frame already there
    session.wantsFocus = true
    endedPreloadKeyRef.current = null

    setIsOpen(true)

    try {
      const files = await session.outcome
      if (files && files.length > 0) {
        onFilesSelected(files)
      }
    } catch (error) {
      if (session.stopped) return
      console.error('Failed to open Tdrive picker:', error)
      setOpenPickerError('tdrivePickerFailed')
    } finally {
      if (sessionRef.current === session) {
        sessionRef.current = null
        readyCallbackRef.current = null
        setIsOpen(false)
      }
    }
  }, [isOpen, platformURL, idToken, onFilesSelected, limits, notifyReady, t])

  const closePicker = useCallback(() => {
    const session = sessionRef.current
    sessionRef.current = null
    session?.stop()
    readyCallbackRef.current = null
    setIsOpen(false)
  }, [])

  const dismissOpenPickerError = useCallback(() => {
    setOpenPickerError(null)
  }, [])

  useEffect(
    () => (): void => {
      sessionRef.current?.stop()
      sessionRef.current = null
    },
    []
  )

  return {
    isOpen,
    containerRef,
    attachContainer,
    openPickerError,
    openPicker,
    closePicker,
    dismissOpenPickerError,
    onReadyToUse
  }
}
