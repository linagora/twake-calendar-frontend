import { useAppSelector } from '@common/app/hooks'
import { selectPlatformURL } from '@common/app/selectors/selectPlatformURL'
import type { RootState } from '@common/app/store'
import { makeIntentFetch } from '@common/features/Tdrive/hooks/useTdrivePicker'
import { ensureSdkSignedIn } from '@common/utils/sdkSession'
import { SdkError, type Sdk } from '@linagora/twake-sdk'
import Intents, { type IntentServiceAPI } from 'cozy-interapp'
import { preloadIntentPage } from './intentPages'
import { useEffect, useRef, useState } from 'react'
import { useStore } from 'react-redux'

/**
 * Why the page cannot serve the intent, before the service exists (nothing
 * can be told to the client then: the page says it):
 * - `unavailable`: not in a frame, no platform for the user, or the stack
 *   refused the token
 * - `forbidden`: the stack does not let Calendar read the intent (its
 *   manifest or the token exchange are not set up)
 * - `untrustedFrame`: a page the intent does not allow frames the client
 *   app, or the stack does not say who may frame it: cozy-interapp told the
 *   client the intent is cancelled
 * - `failed`: the stack or the client did not answer
 */
export type IntentServiceError =
  'unavailable' | 'forbidden' | 'untrustedFrame' | 'failed'

/**
 * How long the client has to answer the `ready` message: an origin that is
 * not the one the stack knows for it never gets it
 */
export const CLIENT_ANSWER_TIMEOUT_MS = 30_000

export type IntentServiceState =
  | { status: 'loading' }
  | {
      status: 'ready'
      service: IntentServiceAPI
      /** The data of the client when it answered, read once */
      data: unknown
    }
  | { status: 'failed'; error: IntentServiceError }

const failed = (error: IntentServiceError): IntentServiceState => ({
  status: 'failed',
  error
})

/** The client gets the error; called again, it is ignored */
export function failIntent(service: IntentServiceAPI, error: Error): void {
  try {
    service.throw(error)
  } catch {
    // Already answered
  }
}

/** The value, or null once the delay is over */
async function withTimeout<T>(
  promise: Promise<T>,
  delayMs: number
): Promise<T | null> {
  let timer = 0
  const timeout = new Promise<null>(resolve => {
    timer = window.setTimeout(() => resolve(null), delayMs)
  })
  try {
    return await Promise.race([promise, timeout])
  } finally {
    window.clearTimeout(timer)
  }
}

/**
 * The client may still answer the handshake once the page gave up on it:
 * it then gets an error, or it would wait for an answer that never comes
 */
function failLateClient(pending: Promise<IntentServiceAPI>): void {
  void pending.then(
    late =>
      failIntent(
        late,
        new Error('Twake Calendar stopped waiting for the client')
      ),
    // Never answered: nothing to tell
    () => {}
  )
}

// What cozy-interapp rejects with when the frame is not allowed
// (createService with requireFrameAncestors): its only sign of that refusal
const UNTRUSTED_FRAME_MESSAGE =
  'Intent service is framed by a page the intent does not allow'

function errorOf(error: unknown): IntentServiceError {
  if (error instanceof Error && error.message === UNTRUSTED_FRAME_MESSAGE) {
    return 'untrustedFrame'
  }
  return error instanceof SdkError && error.status === 403
    ? 'forbidden'
    : 'failed'
}

/** Reads the intent with the token of the stack, then waits for the client */
async function startService(
  intentId: string,
  sdk: Sdk
): Promise<IntentServiceState> {
  const intents = new Intents({ fetch: makeIntentFetch(sdk) })
  try {
    // The id given: cozy-interapp would read the first parameter only. Only
    // the origins the stack allows may frame the page (they include the
    // client): cozy-interapp checks them before the handshake
    const pending = intents.createService(intentId, window, {
      requireFrameAncestors: true
    })
    const service = await withTimeout(pending, CLIENT_ANSWER_TIMEOUT_MS)
    // cozy-interapp replaces getData() on every later data of the client
    if (service !== null) {
      return { status: 'ready', service, data: service.getData() }
    }
    failLateClient(pending)
    return failed('failed')
  } catch (error: unknown) {
    console.error('[intents] Cannot start the service', error)
    return failed(errorOf(error))
  }
}

/** What the page signs the platform client in with */
type StartInputs = { platformURL: string; idToken: string }

/**
 * The platform and the id token to start with, when the page can start:
 * null out of a frame (there is no client to answer), without a platform for
 * the user or before the id token
 */
function readStartInputs(
  isFramed: boolean,
  platformURL: string | null,
  idToken: string | undefined
): StartInputs | null {
  if (!isFramed) return null
  if (!platformURL || !idToken) return null
  return { platformURL, idToken }
}

/** The platform client signed in with the id token, then the service */
async function signInAndStart(
  intentId: string,
  { platformURL, idToken }: StartInputs
): Promise<IntentServiceState> {
  let sdk: Sdk
  try {
    sdk = await ensureSdkSignedIn(platformURL, idToken)
  } catch (error: unknown) {
    console.error('[intents] The stack refused the token', error)
    return failed('unavailable')
  }
  return startService(intentId, sdk)
}

// The intent read, the page of its action loads (intentPages.ts)
function preloadPageOf(state: IntentServiceState): IntentServiceState {
  if (state.status === 'ready') {
    const { action, type } = state.service.getIntent().attributes
    preloadIntentPage(action, type)
  }
  return state
}

/** What the service is started with: the store of the page */
interface StateSource {
  getState: () => RootState
}

// The service started for each store (one per document, one per test): the
// callback starts it as soon as the tokens are in, the page takes it over
const startedServices = new WeakMap<
  StateSource,
  { intentId: string; state: Promise<IntentServiceState> }
>()

/**
 * Starts the service of the intent, once per store: the callback of the
 * sign-in calls it as soon as it has the tokens, so that the token exchange,
 * the read of the intent and the handshake with the client run while the
 * user and their calendars load; useIntentService takes the same one over.
 *
 * @returns null when the page cannot start (out of a frame, no platform for
 * the user, no id token)
 */
export function startIntentService(
  store: StateSource,
  intentId: string
): Promise<IntentServiceState> | null {
  const state = store.getState()
  const inputs = readStartInputs(
    window.parent !== window,
    selectPlatformURL(state),
    state.user.tokens?.id_token
  )
  if (inputs === null) return null
  const started = startedServices.get(store)
  if (started?.intentId === intentId) return started.state
  const service = signInAndStart(intentId, inputs).then(preloadPageOf)
  startedServices.set(store, { intentId, state: service })
  return service
}

/**
 * The cozy-interapp service of the intent the page is for: signs the client
 * of the user's platform (cozy-stack) in with their id token (sdkSession,
 * shared with the Drive picker), reads the intent, then waits for the data of
 * the client (the app that framed the page). Started once, in an Effect, as
 * it talks to the stack and to the page around: a second handshake would
 * answer the client twice (the ref keeps a later run of the Effect, on a
 * renewed id token for instance, from starting again). The callback of the
 * sign-in starts it earlier (startIntentService): the page then takes that
 * one. Used by IntentPage.
 */
export function useIntentService(intentId: string): IntentServiceState {
  const store = useStore<RootState>()
  const platformURL = useAppSelector(selectPlatformURL)
  const idToken = useAppSelector(state => state.user.tokens?.id_token)
  const [state, setState] = useState<IntentServiceState>({ status: 'loading' })
  const startedRef = useRef(false)
  const isFramed = window.parent !== window

  useEffect(() => {
    if (startedRef.current) return
    const service = startIntentService(store, intentId)
    if (service === null) return
    startedRef.current = true
    void service.then(setState)
  }, [store, intentId, isFramed, platformURL, idToken])

  return readStartInputs(isFramed, platformURL, idToken)
    ? state
    : failed('unavailable')
}
