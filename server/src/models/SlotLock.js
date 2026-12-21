const mongoose = require('mongoose');

/**
 * Atomic reservation locks used during batch creation/updates to prevent
 * simultaneous double-bookings across rooms, teachers, students, and daily
 * teacher batch quotas.
 */
const slotLockSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
    },
    batchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Batch',
      required: true,
    },
    resourceType: {
      type: String,
      enum: ['room', 'teacher', 'student', 'teacher_quota'],
      required: true,
    },
    date: {
      type: String,
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

slotLockSchema.index({ batchId: 1 });
slotLockSchema.index({ date: 1, resourceType: 1 });

const SlotLock = mongoose.model('SlotLock', slotLockSchema);

module.exports = SlotLock;

