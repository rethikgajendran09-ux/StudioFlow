const express = require('express');
const healthRoutes = require('./healthRoutes');
const authRoutes = require('./authRoutes');
const overviewRoutes = require('./overviewRoutes');
const instrumentRoutes = require('./instrumentRoutes');
const teacherRoutes = require('./teacherRoutes');
const studentRoutes = require('./studentRoutes');
const roomRoutes = require('./roomRoutes');
const studentAvailabilityRoutes = require('./studentAvailabilityRoutes');
const batchRoutes = require('./batchRoutes');
const portalRoutes = require('./portalRoutes');
const attendanceRoutes = require('./attendanceRoutes');

const router = express.Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/overview', overviewRoutes);
router.use('/instruments', instrumentRoutes);
router.use('/teachers', teacherRoutes);
router.use('/students', studentRoutes);
router.use('/rooms', roomRoutes);
router.use('/student-availability', studentAvailabilityRoutes);
router.use('/batches', batchRoutes);
router.use('/portal', portalRoutes);
router.use('/attendance', attendanceRoutes);

module.exports = router;
