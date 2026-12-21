const mongoose = require('mongoose');
const { STUDIO_DEFAULTS } = require('../config/constants');

const availabilitySlotSchema = new mongoose.Schema(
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
        STUDIO_DEFAULTS.CLOSING_MINUTES - 30,
        'Availability start time leaves insufficient time before closing.',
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

const teacherProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    instruments: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'Instrument',
        },
      ],
      validate: {
        validator(list) {
          return Array.isArray(list) && list.length >= 1;
        },
        message: 'A teacher must be assigned at least one instrument.',
      },
    },
    specialization: {
      type: String,
      trim: true,
      maxlength: [120, 'Specialization cannot exceed 120 characters.'],
      default: '',
    },
    bio: {
      type: String,
      trim: true,
      maxlength: [500, 'Bio cannot exceed 500 characters.'],
      default: '',
    },
    workingDays: {
      type: [Number],
      default: [1, 2, 3, 4, 5, 6], // Mon-Sat
      validate: {
        validator(days) {
          return days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6);
        },
        message: 'Working days must be integers between 0 (Sunday) and 6 (Saturday).',
      },
    },
    availabilitySlots: {
      type: [availabilitySlotSchema],
      default: [],
    },
    maxBatchesPerDay: {
      type: Number,
      default: STUDIO_DEFAULTS.TEACHER_BATCHES_PER_WORKING_DAY,
      min: [1, 'Teacher must support at least 1 batch per day.'],
      max: [STUDIO_DEFAULTS.TEACHER_BATCHES_PER_WORKING_DAY, 'Teacher cannot exceed 2 one-hour batches per working day.'],
    },
    maxStudentsPerDay: {
      type: Number,
      default: STUDIO_DEFAULTS.MAX_STUDENTS_PER_TEACHER_PER_DAY,
      min: [1, 'Max students per day must be at least 1.'],
      max: [STUDIO_DEFAULTS.MAX_STUDENTS_PER_TEACHER_PER_DAY, 'Teacher cannot exceed 4 students per working day.'],
    },
    experienceYears: {
      type: Number,
      default: 0,
      min: [0, 'Experience years cannot be negative.'],
      max: [60, 'Experience years seems invalid.'],
    },
    joinedAt: {
      type: Date,
      default: Date.now,
    },
    isActive: {
      type: Boolean,
      default: true,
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

teacherProfileSchema.index({ instruments: 1, isActive: 1 });

const TeacherProfile = mongoose.model('TeacherProfile', teacherProfileSchema);

module.exports = TeacherProfile;

