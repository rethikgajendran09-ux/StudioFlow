const mongoose = require('mongoose');
const { STUDIO_DEFAULTS } = require('../config/constants');

const studentAvailabilitySlotSchema = new mongoose.Schema(
  {
    dayOfWeek: {
      type: Number,
      required: true,
      min: [0, 'Day of week must be between 0 (Sunday) and 6 (Saturday).'],
      max: [6, 'Day of week must be between 0 (Sunday) and 6 (Saturday).'],
    },
    startMinutes: {
      type: Number,
      required: true,
      min: [
        STUDIO_DEFAULTS.EVENING_START_MINUTES,
        'Availability cannot start before 3:00 PM (900 minutes).',
      ],
      max: [
        STUDIO_DEFAULTS.CLOSING_MINUTES - 60,
        'Availability start time must allow a 1-hour class before 9:00 PM.',
      ],
    },
    endMinutes: {
      type: Number,
      required: true,
      max: [
        STUDIO_DEFAULTS.CLOSING_MINUTES,
        'Availability cannot end after 9:00 PM (1260 minutes).',
      ],
      validate: {
        validator(val) {
          return val > this.startMinutes;
        },
        message: 'Availability end time must be after start time.',
      },
    },
  },
  { _id: false }
);

const studentAvailabilitySchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'StudentProfile',
      required: true,
      unique: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    preferredDays: {
      type: [Number],
      default: [1, 2, 3, 4, 5, 6],
      validate: {
        validator(days) {
          return (
            Array.isArray(days) &&
            days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6)
          );
        },
        message: 'Preferred days must be integers between 0 (Sunday) and 6 (Saturday).',
      },
    },
    availabilitySlots: {
      type: [studentAvailabilitySlotSchema],
      default: [],
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [300, 'Notes cannot exceed 300 characters.'],
      default: '',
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
        return ret;
      },
    },
  }
);

const StudentAvailability = mongoose.model('StudentAvailability', studentAvailabilitySchema);

module.exports = StudentAvailability;

