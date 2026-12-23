// The pages of CREATE and OPEN are chunks of their own (intentPages.ts):
// evaluated when the file of the test loads, the first test does not spend
// its time budget evaluating the event form of the calendar
import '@intents/features/NewEventIntentPage'
import '@intents/features/OpenEventIntentPage'
