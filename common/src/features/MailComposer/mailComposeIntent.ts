import type { App, Sdk } from '@linagora/twake-sdk'
import Intents, { type IntentData, type StartedIntent } from 'cozy-interapp'

// The contract of Twake Mail: twake-mail-frontend docs/cozy-intents.md
export const MAIL_COMPOSE_ACTION = 'CREATE'
export const MAIL_COMPOSE_TYPE = 'io.cozy.mails'

/**
 * How long Twake Mail has to show its composer (`readyToUse`): without the
 * `mailng.embedded-app-url` flag, or when its page fails, it never does
 */
export const MAIL_COMPOSE_READY_TIMEOUT_MS = 30_000

/** How the composer closed: sent, kept in the drafts, or left. */
export type MailComposeOutcome = 'sent' | 'draft' | 'cancelled'

/** The new email: its recipients, and its subject when there is one. */
export interface MailComposeRequest {
  to: string[]
  subject?: string
}

export interface MailComposeEvents {
  onReadyToUse: () => void
  /** The composer draws its own close button: the dialog draws none. */
  onHideCross: () => void
  onShowCross: () => void
}

interface ManifestIntent {
  action?: unknown
  type?: unknown
}

const isManifestIntent = (intent: unknown): intent is ManifestIntent =>
  typeof intent === 'object' && intent !== null

const serves = (
  intent: ManifestIntent,
  action: string,
  type: string
): boolean => {
  const types = Array.isArray(intent.type) ? intent.type : [intent.type]
  // cozy-stack FindIntent: the action ignores case, the type is exact
  return (
    typeof intent.action === 'string' &&
    intent.action.toUpperCase() === action &&
    types.includes(type)
  )
}

/** An installed app declares the intent `action` of `type` in its manifest. */
export function hasIntent(apps: App[], action: string, type: string): boolean {
  return apps.some(
    app =>
      Array.isArray(app.intents) &&
      app.intents.some(
        intent => isManifestIntent(intent) && serves(intent, action, type)
      )
  )
}

/** An installed app declares the composer intent in its manifest. */
export function hasMailComposeIntent(apps: App[]): boolean {
  return hasIntent(apps, MAIL_COMPOSE_ACTION, MAIL_COMPOSE_TYPE)
}

/**
 * What Twake Mail answers: `{ status: 'sent' }`, `{ status: 'draft', draftId }`,
 * null when the user leaves.
 */
export function computeMailComposeOutcome(result: unknown): MailComposeOutcome {
  if (typeof result !== 'object' || result === null) return 'cancelled'
  const status = 'status' in result ? result.status : null
  return status === 'sent' || status === 'draft' ? status : 'cancelled'
}

/** The intents of cozy-interapp, created on the stack with the SDK's token. */
export function makeIntents(sdk: Sdk): Intents {
  return new Intents({
    fetch: (method: string, path: string, body?: unknown) =>
      sdk.fetchJSON(`/${path.replace(/^\/+/, '')}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body)
      })
  })
}

/** The data of the intent: Twake Mail reads `{ to, cc, bcc, subject, body }`. */
export function makeMailComposeData({
  to,
  subject
}: MailComposeRequest): IntentData {
  return subject ? { to, subject } : { to }
}

export interface MailComposeOptions {
  request: MailComposeRequest
  /** The accessible title of the frame. */
  frameTitle: string
  events: MailComposeEvents
}

/**
 * Shows the composer of Twake Mail in `container`, filled with `request`. The
 * container keeps its own size: the frame fills it.
 */
export function startMailCompose(
  sdk: Sdk,
  container: HTMLElement,
  { request, frameTitle, events }: MailComposeOptions
): StartedIntent {
  return makeIntents(sdk)
    .create(
      MAIL_COMPOSE_ACTION,
      MAIL_COMPOSE_TYPE,
      makeMailComposeData(request)
    )
    .start(container, {
      ...events,
      title: frameTitle,
      className: 'u-flex-auto u-w-100 u-h-100 u-bdw-0',
      onResize: () => undefined
    })
}
