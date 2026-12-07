/**
 * Overridden injected aliases for the intents application.
 *
 * To override an `@injected/*` path with a custom implementation inside the intents app:
 * 1. Create your custom implementation under `src/` (e.g. `src/components/MyCustomComponent.tsx`).
 * 2. Add the path relative to `src/` into the array below (e.g. `'components/MyCustomComponent'`).
 *
 * The attendee popover of the framed page only offers the e-mail action: the
 * actions of the calendar (chat, new event) open routes the intents page does
 * not have.
 */
export const injectedAliases: string[] = [
  'components/Attendees/AttendeeActions'
]
