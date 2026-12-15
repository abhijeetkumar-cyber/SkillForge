/**
 * Calendar days in the company's time zone (APP_TIMEZONE, decision D10: Asia/Kolkata).
 *
 * The forms send dates as "YYYY-MM-DD". A start date means the START of that day and
 * a due date the END of that day, in the company's time zone, not in the server's
 * (Render runs in UTC). JavaScript has no "date in a time zone" type, so these helpers
 * use Intl.DateTimeFormat, which knows every zone and its summer time rules.
 */

const DATE_TEXT = /^(\d{4})-(\d{2})-(\d{2})$/;

/** The calendar date and clock time of an instant in a zone: { year, month, day, hour, minute, second }. */
function partsIn(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(date);
  const value = (type) => Number(parts.find((part) => part.type === type).value);
  return { year: value('year'), month: value('month'), day: value('day'), hour: value('hour'), minute: value('minute'), second: value('second') };
}

/** How far the zone's clock is ahead of UTC at this instant, in milliseconds (India: +5:30). */
function offsetMs(date, timeZone) {
  const p = partsIn(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** The instant when the zone's clock shows this date and time. Two passes handle a summer time change. */
function zonedTime(year, month, day, hour, minute, second, ms, timeZone) {
  const wall = Date.UTC(year, month - 1, day, hour, minute, second, ms);
  let guess = wall - offsetMs(new Date(wall), timeZone);
  guess = wall - offsetMs(new Date(guess), timeZone);
  return new Date(guess);
}

/** "2026-12-20" → [2026, 12, 20], or null for anything else. */
function splitDate(text) {
  const match = DATE_TEXT.exec(String(text ?? ''));
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
}

/** true for a real calendar date like "2026-02-28" (not "2026-02-30"). */
function isDateText(text) {
  const parts = splitDate(text);
  if (!parts) return false;
  const [year, month, day] = parts;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** An instant as "YYYY-MM-DD" in the zone (the value of a date input), or '' for null. */
function toDateText(date, timeZone) {
  if (!date) return '';
  const p = partsIn(new Date(date), timeZone);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

/** Today in the zone as "YYYY-MM-DD". */
const todayText = (timeZone, now = new Date()) => toDateText(now, timeZone);

/** "2026-12-20" → the first millisecond of that day in the zone, or null. */
function startOfDay(text, timeZone) {
  const parts = splitDate(text);
  return parts ? zonedTime(...parts, 0, 0, 0, 0, timeZone) : null;
}

/** "2026-12-20" → the last millisecond of that day in the zone, or null. */
function endOfDay(text, timeZone) {
  const parts = splitDate(text);
  return parts ? zonedTime(...parts, 23, 59, 59, 999, timeZone) : null;
}

/** Calendar days from `now` to `date` in the zone (date-fns differenceInCalendarDays): tomorrow 1, yesterday -1. */
function calendarDaysBetween(date, now, timeZone) {
  const dayNumber = (value) => {
    const [year, month, day] = splitDate(toDateText(value, timeZone));
    return Date.UTC(year, month - 1, day) / 86_400_000;
  };
  return dayNumber(date) - dayNumber(now);
}

/** "2026-12-20" plus 3 days → "2026-12-23" (calendar days; months and years roll over). */
function addDaysText(text, days) {
  const [year, month, day] = splitDate(text);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

/** The end of the day `days` calendar days after the day of `date` in the zone (an assessment deadline). */
const endOfDayAfter = (date, days, timeZone) => endOfDay(addDaysText(toDateText(date, timeZone), days), timeZone);

/** An instant plus whole calendar months (date-fns addMonths: 31 January + 1 month = 28 or 29 February). */
function addMonths(date, months) {
  const result = new Date(date);
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result;
}

/** The hour (0-23) on the zone's clock at this instant: the daily jobs send reminders from REMINDER_HOUR. */
function hourIn(date, timeZone) {
  return partsIn(date, timeZone).hour;
}

module.exports = { hourIn, isDateText, toDateText, todayText, startOfDay, endOfDay, calendarDaysBetween, addDaysText, endOfDayAfter, addMonths };
