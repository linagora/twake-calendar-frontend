// Texts of this deployment, in place of the ones of Twake Calendar.
// Copy this file to i18n-overrides.js, next to .env.js. Without it, the
// product texts show.
//
// Per language code (en, fr, es, de, it, ru, vi): the dotted path of a text
// in common/src/locales/<lang>.json, and the text to show instead. A text
// keeps the %{placeholders} of the one it replaces. A key that is not a text
// of the product is left out, with a warning in the browser console.
var I18N_OVERRIDES = {
  en: {
    'calendar.team': 'Unit calendars',
    'search.filter.teamCalendars': 'Unit calendars',
    'calendarPopover.settings.teamCalendarName': 'Unit calendar name'
  },
  fr: {
    'calendar.team': "Calendriers d'unité",
    'search.filter.teamCalendars': "Calendriers d'unité",
    'calendarPopover.settings.teamCalendarName': "Nom du calendrier d'unité"
  }
}
