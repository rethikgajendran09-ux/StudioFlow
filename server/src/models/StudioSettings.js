const mongoose = require('mongoose');
const { STUDIO_DEFAULTS, SMS_EVENT_TYPES } = require('../config/constants');

const studioSettingsSchema = new mongoose.Schema(
  {
    singletonKey: {
      type: String,
      default: 'studio_settings',
      unique: true,
      immutable: true,
    },
    studioName: {
      type: String,
      required: true,
      trim: true,
      default: STUDIO_DEFAULTS.STUDIO_NAME,
    },
    timezone: {
      type: String,
      required: true,
      trim: true,
      default: STUDIO_DEFAULTS.TIMEZONE,
    },
    eveningStartMinutes: {
      type: Number,
      required: true,
      default: STUDIO_DEFAULTS.EVENING_START_MINUTES,
      min: [STUDIO_DEFAULTS.EVENING_START_MINUTES, 'Classes cannot begin earlier than 3:00 PM (900).'],
      max: [STUDIO_DEFAULTS.CLOSING_MINUTES - 60, 'Start time must allow at least one 1-hour session before closing.'],
    },
    closingMinutes: {
      type: Number,
      required: true,
      default: STUDIO_DEFAULTS.CLOSING_MINUTES,
      max: [STUDIO_DEFAULTS.CLOSING_MINUTES, 'Studio closing time cannot exceed 9:00 PM (1260).'],
      validate: {
        validator(val) {
          return val > this.eveningStartMinutes;
        },
        message: 'Closing time must be after evening start time.',
      },
    },
    maxStudentsPerBatch: {
      type: Number,
      required: true,
      default: STUDIO_DEFAULTS.MAX_STUDENTS_PER_BATCH,
      min: 1,
      max: STUDIO_DEFAULTS.MAX_STUDENTS_PER_BATCH,
    },
    teacherBatchesPerWorkingDay: {
      type: Number,
      required: true,
      default: STUDIO_DEFAULTS.TEACHER_BATCHES_PER_WORKING_DAY,
      min: 1,
      max: STUDIO_DEFAULTS.TEACHER_BATCHES_PER_WORKING_DAY,
    },
    defaultSessionDurationMinutes: {
      type: Number,
      required: true,
      default: STUDIO_DEFAULTS.DEFAULT_SESSION_DURATION_MINUTES,
      min: 30,
      max: 120,
    },
    regularClassesPerMonth: {
      type: Number,
      required: true,
      default: STUDIO_DEFAULTS.REGULAR_CLASSES_PER_MONTH,
      min: 1,
      max: 31,
    },
    maxCompensationsPerMonth: {
      type: Number,
      required: true,
      default: STUDIO_DEFAULTS.MAX_COMPENSATIONS_PER_MONTH,
      min: 0,
      max: STUDIO_DEFAULTS.MAX_COMPENSATIONS_PER_MONTH,
    },
    compensationCapScope: {
      type: String,
      enum: ['per_student'],
      default: STUDIO_DEFAULTS.COMPENSATION_CAP_SCOPE,
    },
    reminderLeadMinutes: {
      type: Number,
      default: STUDIO_DEFAULTS.REMINDER_LEAD_MINUTES,
      min: 15,
      max: 1440,
    },
    smsEventsEnabled: {
      type: [String],
      enum: SMS_EVENT_TYPES,
      default: [...SMS_EVENT_TYPES],
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        delete ret.singletonKey;
        return ret;
      },
    },
  }
);

const StudioSettings = mongoose.model('StudioSettings', studioSettingsSchema);

module.exports = StudioSettings;

