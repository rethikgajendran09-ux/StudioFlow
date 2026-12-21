const ROLES = Object.freeze({
  ADMIN: 'admin',
  TEACHER: 'teacher',
  STUDENT: 'student',
});

const ROLE_LIST = Object.freeze(Object.values(ROLES));

// Finalized studio business rules (source of truth for backend defaults)
const STUDIO_DEFAULTS = Object.freeze({
  STUDIO_NAME: 'StudioFlow Music Studio',
  TIMEZONE: 'Asia/Kolkata',
  // Minutes from midnight: 15:00 = 900, 21:00 = 1260
  EVENING_START_MINUTES: 900,
  CLOSING_MINUTES: 1260,
  MAX_STUDENTS_PER_BATCH: 2,
  TEACHER_BATCHES_PER_WORKING_DAY: 2,
  DEFAULT_SESSION_DURATION_MINUTES: 60,
  MAX_STUDENTS_PER_TEACHER_PER_DAY: 4, // 2 batches * 2 students
  REGULAR_CLASSES_PER_MONTH: 8,
  MAX_COMPENSATIONS_PER_MONTH: 2,
  COMPENSATION_CAP_SCOPE: 'per_student', // overall per student across all instruments
  REMINDER_LEAD_MINUTES: 120,
});

const SMS_EVENT_TYPES = Object.freeze([
  'reminder',
  'cancellation',
  'delay',
  'absence',
  'compensation_scheduled',
  'fee_reminder',
]);

const ACCESS_COOKIE_NAME = 'sf_access_token';
const REFRESH_COOKIE_NAME = 'sf_refresh_token';

const DAYS_OF_WEEK = Object.freeze([
  { value: 0, label: 'Sunday' },
  { value: 1, label: 'Monday' },
  { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' },
  { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' },
  { value: 6, label: 'Saturday' },
]);

module.exports = {
  ROLES,
  ROLE_LIST,
  STUDIO_DEFAULTS,
  SMS_EVENT_TYPES,
  ACCESS_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  DAYS_OF_WEEK,
};

