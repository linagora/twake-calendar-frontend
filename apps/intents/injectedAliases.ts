/**
 * Overridden injected aliases for the intents application.
 *
 * To override an `@injected/*` path with a custom implementation inside the intents app:
 * 1. Create your custom implementation under `src/` (e.g. `src/components/MyCustomComponent.tsx`).
 * 2. Add the path relative to `src/` into the array below (e.g. `'components/MyCustomComponent'`).
 *
 * The attendee popover keeps the actions of the calendar: the override
 * re-exports the implementation of the private app, one copy of the code.
 */
export const injectedAliases: string[] = [
  'components/Attendees/AttendeeActions'
]
