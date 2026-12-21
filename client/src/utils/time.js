export function minutesToTime12(minutes) {
  if (!Number.isFinite(minutes)) return '—';
  const hrs24 = Math.floor(minutes / 60);
  const mins = minutes % 60;
  const period = hrs24 >= 12 ? 'PM' : 'AM';
  const hrs12 = hrs24 % 12 === 0 ? 12 : hrs24 % 12;
  return `${hrs12}:${String(mins).padStart(2, '0')} ${period}`;
}

export function formatCurrencyINR(amount) {
  if (!Number.isFinite(amount)) return '—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function getInitials(name) {
  if (!name) return 'SF';
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const DAY_OPTIONS = [
  { value: 0, short: 'Sun', label: 'Sunday' },
  { value: 1, short: 'Mon', label: 'Monday' },
  { value: 2, short: 'Tue', label: 'Tuesday' },
  { value: 3, short: 'Wed', label: 'Wednesday' },
  { value: 4, short: 'Thu', label: 'Thursday' },
  { value: 5, short: 'Fri', label: 'Friday' },
  { value: 6, short: 'Sat', label: 'Saturday' },
];

// Evening studio options: 3:00 PM (900) through 9:00 PM (1260) in 30-minute steps
export const EVENING_TIME_OPTIONS = Array.from({ length: 13 }, (_, idx) => {
  const minutes = 900 + idx * 30;
  return { value: minutes, label: minutesToTime12(minutes) };
});

// Valid 1-hour class start times: 3:00 PM (900) through 8:00 PM (1200) in 30-minute steps
export const CLASS_START_OPTIONS = Array.from({ length: 11 }, (_, idx) => {
  const minutes = 900 + idx * 30;
  return {
    value: minutes,
    label: `${minutesToTime12(minutes)} – ${minutesToTime12(minutes + 60)}`,
    shortLabel: minutesToTime12(minutes),
  };
});

// Formats local date as YYYY-MM-DD in Asia/Kolkata
export function getTodayIstDateString() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function getCurrentMonthKeyIst() {
  return getTodayIstDateString().slice(0, 7);
}

export function addDaysToDateString(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

// Returns Monday..Sunday (7 YYYY-MM-DD strings) containing the given date
export function getWeekDatesFrom(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay(); // 0=Sun..6=Sat
  const offsetToMonday = day === 0 ? -6 : 1 - day;
  const monday = addDaysToDateString(dateStr, offsetToMonday);
  return Array.from({ length: 7 }, (_, i) => addDaysToDateString(monday, i));
}

export function formatShortDate(dateStr) {
  if (!dateStr) return '—';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(dt);
}

export function formatFullDate(dateStr) {
  if (!dateStr) return '—';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(dt);
}

