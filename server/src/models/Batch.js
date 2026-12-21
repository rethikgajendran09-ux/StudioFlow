const mongoose = require('mongoose');
const { STUDIO_DEFAULTS } = require('../config/constants');

const batchSchema = new mongoose.Schema(
  {
    date: {
      type: String,
      required: [true, 'Class date is required.'],
      trim: true,
      match: [/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format.'],
    },
    dayOfWeek: {
      type: Number,
      required: true,
      min: 0,
      max: 6,
    },
    startMinutes: {
      type: Number,
      required: [true, 'Start time is required.'],
      min: [
        STUDIO_DEFAULTS.EVENING_START_MINUTES,
        'Classes cannot start before 3:00 PM (900 minutes).',
      ],
      max: [
        STUDIO_DEFAULTS.CLOSING_MINUTES - STUDIO_DEFAULTS.DEFAULT_SESSION_DURATION_MINUTES,
        'One-hour class cannot start after 8:00 PM (1200 minutes).',
      ],
      validate: {
        validator(val) {
          return Number.isInteger(val) && val % 30 === 0;
        },
        message: 'Class start time must be on a 30-minute boundary.',
      },
    },
    endMinutes: {
      type: Number,
      required: [true, 'End time is required.'],
      max: [
        STUDIO_DEFAULTS.CLOSING_MINUTES,
        'Classes cannot end after 9:00 PM (1260 minutes).',
      ],
      validate: {
        validator(val) {
          return val - this.startMinutes === STUDIO_DEFAULTS.DEFAULT_SESSION_DURATION_MINUTES;
        },
        message: 'Each class must last exactly 1 hour (60 minutes).',
      },
    },
    startsAt: {
      type: Date,
      required: true,
    },
    endsAt: {
      type: Date,
      required: true,
    },
    instrumentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Instrument',
      required: [true, 'Instrument is required.'],
    },
    teacherId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TeacherProfile',
      required: [true, 'Teacher is required.'],
    },
    teacherUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    roomId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Room',
      required: [true, 'Room is required.'],
    },
    studentIds: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'StudentProfile',
        },
      ],
      required: true,
      validate: {
        validator(list) {
          if (!Array.isArray(list)) return false;
          const unique = new Set(list.map(String));
          return (
            list.length >= 1 &&
            list.length <= STUDIO_DEFAULTS.MAX_STUDENTS_PER_BATCH &&
            unique.size === list.length
          );
        },
        message: 'A batch must contain between 1 and 2 unique students.',
      },
    },
    studentUserIds: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
        },
      ],
      required: true,
    },
    status: {
      type: String,
      enum: ['scheduled', 'cancelled'],
      default: 'scheduled',
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [400, 'Notes cannot exceed 400 characters.'],
      default: '',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    cancelledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    cancellationReason: {
      type: String,
      trim: true,
      maxlength: [300, 'Cancellation reason cannot exceed 300 characters.'],
      default: '',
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

// Indexes optimized for scheduling views & conflict detection
batchSchema.index({ date: 1, startMinutes: 1, status: 1 });
batchSchema.index({ roomId: 1, date: 1, startMinutes: 1, endMinutes: 1, status: 1 });
batchSchema.index({ teacherId: 1, date: 1, status: 1 });
batchSchema.index({ studentIds: 1, date: 1, status: 1 });
batchSchema.index({ teacherUserId: 1, date: 1, status: 1 });
batchSchema.index({ studentUserIds: 1, date: 1, status: 1 });
batchSchema.index({ instrumentId: 1, date: 1 });

const Batch = mongoose.model('Batch', batchSchema);

module.exports = Batch;

