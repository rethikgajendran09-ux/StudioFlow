const mongoose = require('mongoose');
const { STUDIO_DEFAULTS } = require('../config/constants');

function toSlug(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const instrumentSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Instrument name is required.'],
      unique: true,
      trim: true,
      minlength: [2, 'Instrument name must be at least 2 characters.'],
      maxlength: [60, 'Instrument name cannot exceed 60 characters.'],
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    description: {
      type: String,
      trim: true,
      maxlength: [300, 'Description cannot exceed 300 characters.'],
      default: '',
    },
    defaultMonthlyFee: {
      type: Number,
      required: [true, 'Default monthly fee is required.'],
      min: [0, 'Default monthly fee cannot be negative.'],
    },
    defaultDurationMinutes: {
      type: Number,
      default: STUDIO_DEFAULTS.DEFAULT_SESSION_DURATION_MINUTES,
      min: [30, 'Session duration must be at least 30 minutes.'],
      max: [180, 'Session duration cannot exceed 180 minutes.'],
    },
    classesPerMonth: {
      type: Number,
      default: STUDIO_DEFAULTS.REGULAR_CLASSES_PER_MONTH,
      min: [1, 'Classes per month must be at least 1.'],
      max: [31, 'Classes per month cannot exceed 31.'],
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

instrumentSchema.pre('validate', function setSlug() {
  if (this.name && (!this.slug || this.isModified('name'))) {
    this.slug = toSlug(this.name);
  }
});

instrumentSchema.index({ isActive: 1, name: 1 });

const Instrument = mongoose.model('Instrument', instrumentSchema);

module.exports = Instrument;

