const mongoose = require('mongoose');
const { STUDIO_DEFAULTS } = require('../config/constants');

const roomSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Room name is required.'],
      unique: true,
      trim: true,
      minlength: [2, 'Room name must be at least 2 characters.'],
      maxlength: [60, 'Room name cannot exceed 60 characters.'],
    },
    code: {
      type: String,
      required: [true, 'Room code is required.'],
      unique: true,
      trim: true,
      uppercase: true,
      maxlength: [16, 'Room code cannot exceed 16 characters.'],
    },
    capacity: {
      type: Number,
      default: STUDIO_DEFAULTS.MAX_STUDENTS_PER_BATCH,
      min: [1, 'Room capacity must be at least 1.'],
      max: [STUDIO_DEFAULTS.MAX_STUDENTS_PER_BATCH, 'Batch room capacity cannot exceed 2 students.'],
    },
    supportedInstruments: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Instrument',
      },
    ],
    operatingStartMinutes: {
      type: Number,
      default: STUDIO_DEFAULTS.EVENING_START_MINUTES,
      min: [STUDIO_DEFAULTS.EVENING_START_MINUTES, 'Room cannot open before 3:00 PM (900 minutes).'],
      max: [STUDIO_DEFAULTS.CLOSING_MINUTES - 60, 'Room start time leaves insufficient time before closing.'],
    },
    operatingEndMinutes: {
      type: Number,
      default: STUDIO_DEFAULTS.CLOSING_MINUTES,
      max: [STUDIO_DEFAULTS.CLOSING_MINUTES, 'Room cannot operate past 9:00 PM (1260 minutes).'],
      validate: {
        validator(val) {
          return val > this.operatingStartMinutes;
        },
        message: 'Operating end time must be after operating start time.',
      },
    },
    floor: {
      type: String,
      trim: true,
      maxlength: [40, 'Floor label cannot exceed 40 characters.'],
      default: '',
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [300, 'Notes cannot exceed 300 characters.'],
      default: '',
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

roomSchema.index({ isActive: 1, name: 1 });

const Room = mongoose.model('Room', roomSchema);

module.exports = Room;

