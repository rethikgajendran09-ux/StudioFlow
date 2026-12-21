const express = require('express');
const authenticate = require('../middleware/auth');
const authorize = require('../middleware/authorize');
const { ROLES } = require('../config/constants');
const Instrument = require('../models/Instrument');
const Room = require('../models/Room');
const TeacherProfile = require('../models/TeacherProfile');
const StudentProfile = require('../models/StudentProfile');
const StudioSettings = require('../models/StudioSettings');

const router = express.Router();

// Role-scoped overview returning real MongoDB counts
router.get('/admin', authenticate, authorize(ROLES.ADMIN), async (_req, res) => {
  const [instrumentCount, roomCount, teacherCount, studentCount, settings, instruments, rooms] =
    await Promise.all([
      Instrument.countDocuments({ isActive: true }),
      Room.countDocuments({ isActive: true }),
      TeacherProfile.countDocuments({ isActive: true }),
      StudentProfile.countDocuments({ isActive: true }),
      StudioSettings.findOne({ singletonKey: 'studio_settings' }),
      Instrument.find({ isActive: true })
        .sort({ name: 1 })
        .select('name slug defaultMonthlyFee defaultDurationMinutes classesPerMonth'),
      Room.find({ isActive: true })
        .sort({ code: 1 })
        .select('name code capacity operatingStartMinutes operatingEndMinutes floor'),
    ]);

  res.status(200).json({
    success: true,
    data: {
      counts: {
        instruments: instrumentCount,
        rooms: roomCount,
        teachers: teacherCount,
        students: studentCount,
      },
      settings,
      instruments,
      rooms,
    },
  });
});

router.get('/teacher', authenticate, authorize(ROLES.TEACHER), async (req, res) => {
  const [profile, settings] = await Promise.all([
    TeacherProfile.findOne({ userId: req.user._id }).populate(
      'instruments',
      'name slug defaultDurationMinutes classesPerMonth'
    ),
    StudioSettings.findOne({ singletonKey: 'studio_settings' }).select(
      'studioName timezone eveningStartMinutes closingMinutes maxStudentsPerBatch teacherBatchesPerWorkingDay defaultSessionDurationMinutes'
    ),
  ]);

  res.status(200).json({
    success: true,
    data: {
      profile,
      settings,
    },
  });
});

router.get('/student', authenticate, authorize(ROLES.STUDENT), async (req, res) => {
  const [profile, settings] = await Promise.all([
    StudentProfile.findOne({ userId: req.user._id }),
    StudioSettings.findOne({ singletonKey: 'studio_settings' }).select(
      'studioName timezone eveningStartMinutes closingMinutes regularClassesPerMonth'
    ),
  ]);

  res.status(200).json({
    success: true,
    data: {
      profile,
      settings,
    },
  });
});

module.exports = router;
