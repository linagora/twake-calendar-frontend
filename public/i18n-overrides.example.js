// Texts of this deployment, in place of the ones of Twake Calendar.
// Copy this file to i18n-overrides.js, next to .env.js. Without it, the
// product texts show.
//
// Per language code (en, fr, es, de, it, ru, vi): the dotted path of a text
// in common/src/locales/<lang>.json, and the text to show instead. A text
// keeps the %{placeholders} of the one it replaces. A key the product does
// not have changes nothing.
// Here, team calendars are named after units.
var I18N_OVERRIDES = {
  fr: {
    'calendar.team': "Calendriers d'unité",
    'search.filter.teamCalendars': "Calendriers d'unité",
    'calendarPopover.settings.teamCalendarName': "Nom du calendrier d'unité",
    'event.teamOrganizerWithName': "Organisateur de l'unité : %{organizerName}",
    'event.teamOrganizer': "Organisateur de l'unité",
    'tooltip.teamOrganizer':
      "%{displayName} a organisé cet événement pour l'unité",
    'tooltip.eventInTeamCalendar':
      "Cet événement a été organisé par l'unité %{teamName}"
  },
  en: {
    'calendar.team': 'Unit calendars',
    'search.filter.teamCalendars': 'Unit calendars',
    'calendarPopover.settings.teamCalendarName': 'Unit calendar name',
    'event.teamOrganizerWithName': 'Unit organizer: %{organizerName}',
    'event.teamOrganizer': 'Unit organizer',
    'tooltip.teamOrganizer': '%{displayName} organized this event for the unit',
    'tooltip.eventInTeamCalendar':
      'This event was organized by the unit %{teamName}'
  }
}
