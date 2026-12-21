const mongoose = require('mongoose');

const ATTENDANCE_STATUSES = Object.freeze(['present', 'absent', 'late']);

const attendanceSchema = new mongoose.Schema(
  {
    batchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Batch',
      required: [true, 'Batch reference is required.'],
    },
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'StudentProfile',
      required: [true, 'Student profile reference is required.'],
    },
    studentUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Student user reference is required.'],
    },
    teacherId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TeacherProfile',
      required: [true, 'Teacher profile reference is required.'],
    },
    teacherUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Teacher user reference is required.'],
    },
    instrumentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Instrument',
      required: [true, 'Instrument reference is required.'],
    },
    roomId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Room',
      default: null,
    },
    classDate: {
      type: String,
      required: [true, 'Class date is required.'],
      trim: true,
      match: [/^\d{4}-\d{2}-\d{2}$/, 'Class date must be in YYYY-MM-DD format.'],
    },
    monthKey: {
      type: String,
      required: [true, 'Month key is required.'],
      trim: true,
      match: [/^\d{4}-\d{2}$/, 'Month key must be in YYYY-MM format.'],
    },
    status: {
      type: String,
      enum: {
        values: ATTENDANCE_STATUSES,
        message: 'Attendance status must be present, absent, or late.',
      },
      required: [true, 'Attendance status is required.'],
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [300, 'Notes cannot exceed 300 characters.'],
      default: '',
    },
    markedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Marked-by user reference is required.'],
    },
    markedAt: {
      type: Date,
      default: Date.now,
    },
    correctedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    correctedAt: {
      type: Date,
      default: null,
    },
    correctionReason: {
      type: String,
      trim: true,
      maxlength: [300, 'Correction reason cannot exceed 300 characters.'],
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

// Prevent duplicate attendance records for the same student + batch + class date
attendanceSchema.index({ studentId: 1, batchId: 1, classDate: 1 }, { unique: true });

// Query optimization indexes
attendanceSchema.index({ monthKey: 1, studentId: 1, instrumentId: 1 });
attendanceSchema.index({ studentUserId: 1, monthKey: 1, classDate: -1 });
attendanceSchema.index({ teacherUserId: 1, classDate: -1 });
attendanceSchema.index({ instrumentId: 1, classDate: -1 });
attendanceSchema.index({ status: 1, classDate: -1 });
attendanceSchema.index({ batchId: 1, classDate: 1 });

attendanceSchema.pre('validate', function syncMonthKey() {
  if (this.classDate && /^\d{4}-\d{2}-\d{2}$/.test(this.classDate)) {
    this.monthKey = this.classDate.slice(0, 7);
  }
});

const Attendance = mongoose.model('Attendance', attendanceSchema);

module.exports = Attendance;
module.exports.ATTENDANCE_STATUSES = ATTENDANCE_STATUSES;

