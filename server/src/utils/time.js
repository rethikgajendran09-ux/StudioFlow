const { STUDIO_DEFAULTS, DAYS_OF_WEEK } = require('../config/constants');

const DATE_STRING_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const IST_OFFSET = '+05:30';

function minutesToTime24(minutes) {
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

function minutesToTime12(minutes) {
  const hrs24 = Math.floor(minutes / 60);
  const mins = minutes % 60;
  const period = hrs24 >= 12 ? 'PM' : 'AM';
  const hrs12 = hrs24 % 12 === 0 ? 12 : hrs24 % 12;
  return `${hrs12}:${String(mins).padStart(2, '0')} ${period}`;
}

function getDayLabel(dayOfWeek) {
  return DAYS_OF_WEEK.find((d) => d.value === dayOfWeek)?.label || `Day ${dayOfWeek}`;
}

function isValidDateString(dateStr) {
  if (!DATE_STRING_REGEX.test(String(dateStr || ''))) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function getDayOfWeekFromDate(dateStr) {
  if (!isValidDateString(dateStr)) {
    throw new Error(`Invalid date string: ${dateStr}`);
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function buildIstDateRange(dateStr, startMinutes, endMinutes) {
  if (!isValidDateString(dateStr)) {
    throw new Error(`Invalid date string: ${dateStr}`);
  }
  const startTime = minutesToTime24(startMinutes);
  const endTime = minutesToTime24(endMinutes);
  return {
    startsAt: new Date(`${dateStr}T${startTime}:00${IST_OFFSET}`),
    endsAt: new Date(`${dateStr}T${endTime}:00${IST_OFFSET}`),
  };
}

function isWithinStudioHours(
  startMinutes,
  endMinutes,
  studioStart = STUDIO_DEFAULTS.EVENING_START_MINUTES,
  studioClose = STUDIO_DEFAULTS.CLOSING_MINUTES
) {
  return (
    Number.isInteger(startMinutes) &&
    Number.isInteger(endMinutes) &&
    startMinutes >= studioStart &&
    endMinutes <= studioClose &&
    endMinutes > startMinutes
  );
}

function slotsOverlap(startA, endA, startB, endB) {
  return startA < endB && endA > startB;
}

/**
 * Expands a [startMinutes, endMinutes) interval into 30-minute bucket starts.
 * Example: [900, 960) (3:00–4:00 PM) -> [900, 930].
 * Any overlapping 30-minute-aligned interval shares at least one bucket.
 */
function getHalfHourBuckets(startMinutes, endMinutes) {
  const buckets = [];
  for (let m = startMinutes; m < endMinutes; m += 30) {
    buckets.push(m);
  }
  return buckets;
}

function doesAvailabilityCover(availabilitySlots, dayOfWeek, startMinutes, endMinutes) {
  return availabilitySlots.some(
    (slot) =>
      slot.dayOfWeek === dayOfWeek &&
      slot.startMinutes <= startMinutes &&
      slot.endMinutes >= endMinutes
  );
}

const MONTH_KEY_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

function isValidMonthKey(monthKey) {
  return MONTH_KEY_REGEX.test(String(monthKey || ''));
}

function getCurrentMonthKeyIst(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
  }).format(now);
}

function getMonthDateBounds(monthKey) {
  if (!isValidMonthKey(monthKey)) {
    throw new Error(`Invalid month key: ${monthKey}`);
  }
  const [y, m] = monthKey.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return {
    from: `${monthKey}-01`,
    to: `${monthKey}-${String(lastDay).padStart(2, '0')}`,
  };
}

/**
 * Returns true if the class has not yet started in Asia/Kolkata.
 * Uses exact UTC instant computed from IST (+05:30).
 */
function isFutureClass(dateStr, startMinutes, now = new Date()) {
  const { startsAt } = buildIstDateRange(dateStr, startMinutes, startMinutes + 60);
  return startsAt.getTime() > now.getTime();
}

module.exports = {
  DATE_STRING_REGEX,
  MONTH_KEY_REGEX,
  minutesToTime24,
  minutesToTime12,
  getDayLabel,
  isValidDateString,
  isValidMonthKey,
  getCurrentMonthKeyIst,
  getMonthDateBounds,
  getDayOfWeekFromDate,
  buildIstDateRange,
  isFutureClass,
  isWithinStudioHours,
  slotsOverlap,
  getHalfHourBuckets,
  doesAvailabilityCover,
};
