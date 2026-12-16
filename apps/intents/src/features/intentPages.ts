import { isNewEventIntent } from './newEventIntent'
import { isOpenEventIntent } from './openEventIntent'

// One opening serves one action: the form of CREATE (the event form of the
// calendar) and the preview of OPEN are their own chunks, loaded and
// evaluated only for their action (IntentPage). PICK, a light list, stays in
// the page.

/** The chunk of the form of CREATE */
export const loadNewEventIntentPage = (): Promise<
  typeof import('./NewEventIntentPage')
> => import('./NewEventIntentPage')

/** The chunk of the preview of OPEN */
export const loadOpenEventIntentPage = (): Promise<
  typeof import('./OpenEventIntentPage')
> => import('./OpenEventIntentPage')

/**
 * Starts loading the page of the action, as soon as the service read the
 * intent (useIntentService): it loads while the calendars of the user do,
 * and IntentPage finds it loaded. A chunk that fails to load is loaded again
 * by IntentPage, which says it failed.
 */
export function preloadIntentPage(action: string, type: string): void {
  if (isNewEventIntent(action, type)) {
    loadNewEventIntentPage().catch(() => undefined)
  } else if (isOpenEventIntent(action, type)) {
    loadOpenEventIntentPage().catch(() => undefined)
  }
}
