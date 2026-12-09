// Three helpers from the date-fns library:
// addDays adds days to a date, format turns a date into text,
// and formatDistanceToNowStrict describes how far a date is from now.
import { addDays, format, formatDistanceToNowStrict } from 'date-fns';

/**
 * Date helpers built on date-fns. The API sends dates as ISO strings
 * ("2026-12-06T09:00:00.000Z"); these functions turn them into text.
 */

/** "6 Dec 2026" */
export function formatDate(isoDate) {
  // new Date() turns the ISO string into a Date object.
  // The pattern 'd MMM yyyy' means: day number, short month name, four digit year.
  return format(new Date(isoDate), 'd MMM yyyy');
}

/** "in 5 days", "3 days ago" */
export function formatRelative(isoDate) {
  // Measure the distance from now in whole units, like "5 days".
  // addSuffix adds "in" for future dates and "ago" for past dates.
  return formatDistanceToNowStrict(new Date(isoDate), { addSuffix: true });
}

/**
 * An ISO date `days` from now (negative: in the past). Mock data uses it so
 * the demo always has overdue, due-soon and expiring items, whatever day
 * the app runs on.
 */
export function daysFromNow(days) {
  // Take today, add the days, and turn the result back into an ISO string like the API sends.
  return addDays(new Date(), days).toISOString();
}
