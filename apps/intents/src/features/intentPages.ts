import { useEffect, useState } from 'react'
import { isNewEventIntent } from './newEventIntent'
import { isOpenEventIntent } from './openEventIntent'

// One opening serves one action: the form of CREATE (the event form of the
// calendar) and the preview of OPEN are their own chunks, loaded and
// evaluated only for their action (IntentPage). PICK, a light list, stays in
// the page.
//
// No React.lazy: it suspends at its first render even when the chunk is
// already there, and React then holds the content back behind the fallback
// (its throttle of Suspense reveals, 300 ms in React 19). The page renders
// the module once it is loaded, the loader until then.

/** A chunk loaded once, its module kept once it is there */
interface PageChunk<T> {
  load: () => Promise<T>
  /** The module, once loaded */
  loaded: () => T | null
}

function pageChunk<T>(importChunk: () => Promise<T>): PageChunk<T> {
  let module: T | null = null
  let loading: Promise<T> | null = null
  return {
    load: () => {
      loading ??= importChunk().then(
        loadedModule => {
          module = loadedModule
          return loadedModule
        },
        (error: unknown) => {
          // A chunk lost on a flaky network is asked for again next time
          loading = null
          throw error
        }
      )
      return loading
    },
    loaded: () => module
  }
}

/** The chunk of the form of CREATE */
export const newEventIntentPage = pageChunk(
  () => import('./NewEventIntentPage')
)

/** The chunk of the preview of OPEN */
export const openEventIntentPage = pageChunk(
  () => import('./OpenEventIntentPage')
)

/**
 * The module of the chunk, null while it loads. A chunk that cannot be
 * loaded throws at the render, for the ErrorBoundary around the page.
 */
export function usePageChunk<T>(chunk: PageChunk<T>): T | null {
  const [state, setState] = useState<{ module: T | null; error?: Error }>(
    () => ({ module: chunk.loaded() })
  )
  useEffect(() => {
    if (state.module !== null) return
    let isCurrent = true
    const load = async (): Promise<void> => {
      try {
        const module = await chunk.load()
        if (isCurrent) setState({ module })
      } catch (error: unknown) {
        const failure =
          error instanceof Error ? error : new Error('The page cannot load')
        if (isCurrent) setState({ module: null, error: failure })
      }
    }
    void load()
    return (): void => {
      isCurrent = false
    }
  }, [chunk, state.module])
  if (state.error) throw state.error
  return state.module
}

/**
 * Starts loading the page of the action, as soon as the service read the
 * intent (useIntentService): it loads while the calendars of the user do,
 * and IntentPage finds it loaded.
 */
export function preloadIntentPage(action: string, type: string): void {
  if (isNewEventIntent(action, type)) {
    newEventIntentPage.load().catch(() => undefined)
  } else if (isOpenEventIntent(action, type)) {
    openEventIntentPage.load().catch(() => undefined)
  }
}
