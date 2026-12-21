const { env, validateSeedEnv } = require('../config/env');
const { connectDB, disconnectDB } = require('../config/db');
const { ROLES, STUDIO_DEFAULTS } = require('../config/constants');
const User = require('../models/User');
const Instrument = require('../models/Instrument');
const Room = require('../models/Room');
const TeacherProfile = require('../models/TeacherProfile');
const StudioSettings = require('../models/StudioSettings');
const logger = require('../utils/logger');

const SEED_INSTRUMENTS = [
  {
    name: 'Guitar',
    slug: 'guitar',
    description: 'Acoustic, classical, and electric guitar lessons covering chords, rhythm, lead, and music theory.',
    defaultMonthlyFee: 2500,
    defaultDurationMinutes: 60,
    classesPerMonth: 8,
  },
  {
    name: 'Keyboard',
    slug: 'keyboard',
    description: 'Electronic keyboard and piano foundations, sight-reading, harmony, and accompaniment.',
    defaultMonthlyFee: 2500,
    defaultDurationMinutes: 60,
    classesPerMonth: 8,
  },
  {
    name: 'Drums',
    slug: 'drums',
    description: 'Drum kit technique, groove building, timing, fills, and dynamic control.',
    defaultMonthlyFee: 3000,
    defaultDurationMinutes: 60,
    classesPerMonth: 8,
  },
  {
    name: 'Violin',
    slug: 'violin',
    description: 'Bow control, intonation, scales, and expressive solo and ensemble repertoire.',
    defaultMonthlyFee: 2800,
    defaultDurationMinutes: 60,
    classesPerMonth: 8,
  },
  {
    name: 'Singing',
    slug: 'singing',
    description: 'Vocal warm-ups, breath control, pitch accuracy, projection, and stage performance.',
    defaultMonthlyFee: 2400,
    defaultDurationMinutes: 60,
    classesPerMonth: 8,
  },
];

// Two distinct sample teachers per instrument (10 teachers total)
const SEED_TEACHERS = [
  // Guitar
  {
    name: 'Aarav Menon',
    email: 'aarav.menon@studioflow.local',
    phone: '+919000000101',
    instrumentSlug: 'guitar',
    specialization: 'Acoustic & Fingerstyle Guitar',
    experienceYears: 7,
    workingDays: [1, 2, 3, 4, 5, 6],
  },
  {
    name: 'Rohan Kulkarni',
    email: 'rohan.kulkarni@studioflow.local',
    phone: '+919000000102',
    instrumentSlug: 'guitar',
    specialization: 'Electric Guitar & Contemporary Rock',
    experienceYears: 5,
    workingDays: [1, 2, 3, 4, 5, 6],
  },
  // Keyboard
  {
    name: 'Meera Iyer',
    email: 'meera.iyer@studioflow.local',
    phone: '+919000000201',
    instrumentSlug: 'keyboard',
    specialization: 'Classical Piano & Sight Reading',
    experienceYears: 9,
    workingDays: [1, 2, 3, 4, 5, 6],
  },
  {
    name: 'Siddharth Nair',
    email: 'siddharth.nair@studioflow.local',
    phone: '+919000000202',
    instrumentSlug: 'keyboard',
    specialization: 'Modern Chords & Synth Arrangement',
    experienceYears: 6,
    workingDays: [1, 2, 3, 4, 5, 6],
  },
  // Drums
  {
    name: 'Vikram Deshmukh',
    email: 'vikram.deshmukh@studioflow.local',
    phone: '+919000000301',
    instrumentSlug: 'drums',
    specialization: 'Rock, Funk & Live Session Drumming',
    experienceYears: 8,
    workingDays: [1, 2, 3, 4, 5, 6],
  },
  {
    name: 'Kabir Sharma',
    email: 'kabir.sharma@studioflow.local',
    phone: '+919000000302',
    instrumentSlug: 'drums',
    specialization: 'Rudiments, Timing & Percussion',
    experienceYears: 5,
    workingDays: [1, 2, 3, 4, 5, 6],
  },
  // Violin
  {
    name: 'Ananya Rao',
    email: 'ananya.rao@studioflow.local',
    phone: '+919000000401',
    instrumentSlug: 'violin',
    specialization: 'Western Classical Violin',
    experienceYears: 10,
    workingDays: [1, 2, 3, 4, 5, 6],
  },
  {
    name: 'Devika Joshi',
    email: 'devika.joshi@studioflow.local',
    phone: '+919000000402',
    instrumentSlug: 'violin',
    specialization: 'Strings Technique & Ensemble Play',
    experienceYears: 6,
    workingDays: [1, 2, 3, 4, 5, 6],
  },
  // Singing
  {
    name: 'Priya Subramanian',
    email: 'priya.subramanian@studioflow.local',
    phone: '+919000000501',
    instrumentSlug: 'singing',
    specialization: 'Contemporary Vocals & Breath Technique',
    experienceYears: 8,
    workingDays: [1, 2, 3, 4, 5, 6],
  },
  {
    name: 'Nikhil Verma',
    email: 'nikhil.verma@studioflow.local',
    phone: '+919000000502',
    instrumentSlug: 'singing',
    specialization: 'Vocal Performance & Ear Training',
    experienceYears: 7,
    workingDays: [1, 2, 3, 4, 5, 6],
  },
];

// Five independent music rooms operating 3:00 PM – 9:00 PM
const SEED_ROOMS = [
  {
    name: 'Studio Room 1 — Strings',
    code: 'RM-101',
    capacity: STUDIO_DEFAULTS.MAX_STUDENTS_PER_BATCH,
    supportedInstrumentSlugs: ['guitar', 'violin'],
    floor: 'Ground Floor',
    notes: 'Acoustic treatment optimized for guitar and violin.',
  },
  {
    name: 'Studio Room 2 — Keys',
    code: 'RM-102',
    capacity: STUDIO_DEFAULTS.MAX_STUDENTS_PER_BATCH,
    supportedInstrumentSlugs: ['keyboard'],
    floor: 'Ground Floor',
    notes: 'Equipped with dual weighted digital keyboards.',
  },
  {
    name: 'Studio Room 3 — Percussion',
    code: 'RM-103',
    capacity: STUDIO_DEFAULTS.MAX_STUDENTS_PER_BATCH,
    supportedInstrumentSlugs: ['drums'],
    floor: 'Ground Floor',
    notes: 'Sound-isolated room with full acoustic and practice kits.',
  },
  {
    name: 'Studio Room 4 — Vocals',
    code: 'RM-104',
    capacity: STUDIO_DEFAULTS.MAX_STUDENTS_PER_BATCH,
    supportedInstrumentSlugs: ['singing', 'keyboard'],
    floor: 'First Floor',
    notes: 'Condenser mic setup, studio monitors, and guide keyboard.',
  },
  {
    name: 'Studio Room 5 — Flex Suite',
    code: 'RM-105',
    capacity: STUDIO_DEFAULTS.MAX_STUDENTS_PER_BATCH,
    supportedInstrumentSlugs: ['guitar', 'keyboard', 'violin', 'singing'],
    floor: 'First Floor',
    notes: 'Flexible room for overflow batches and compensation classes.',
  },
];

async function runSeed() {
  validateSeedEnv(env);
  await connectDB(env.MONGO_URI);

  logger.info('Starting idempotent StudioFlow seed...');

  // 1. Default studio settings
  const settings = await StudioSettings.findOneAndUpdate(
    { singletonKey: 'studio_settings' },
    {
      $setOnInsert: {
        singletonKey: 'studio_settings',
        studioName: STUDIO_DEFAULTS.STUDIO_NAME,
        timezone: env.TIMEZONE || STUDIO_DEFAULTS.TIMEZONE,
        eveningStartMinutes: STUDIO_DEFAULTS.EVENING_START_MINUTES,
        closingMinutes: STUDIO_DEFAULTS.CLOSING_MINUTES,
        maxStudentsPerBatch: STUDIO_DEFAULTS.MAX_STUDENTS_PER_BATCH,
        teacherBatchesPerWorkingDay: STUDIO_DEFAULTS.TEACHER_BATCHES_PER_WORKING_DAY,
        defaultSessionDurationMinutes: STUDIO_DEFAULTS.DEFAULT_SESSION_DURATION_MINUTES,
        regularClassesPerMonth: STUDIO_DEFAULTS.REGULAR_CLASSES_PER_MONTH,
        maxCompensationsPerMonth: STUDIO_DEFAULTS.MAX_COMPENSATIONS_PER_MONTH,
        compensationCapScope: STUDIO_DEFAULTS.COMPENSATION_CAP_SCOPE,
        reminderLeadMinutes: STUDIO_DEFAULTS.REMINDER_LEAD_MINUTES,
      },
    },
    { upsert: true, new: true }
  );
  logger.info('Studio settings ensured', { id: String(settings._id) });

  // 2. Initial admin account (from environment variables only)
  const adminEmail = env.SEED_ADMIN_EMAIL.trim().toLowerCase();
  let adminUser = await User.findOne({ email: adminEmail });
  if (!adminUser) {
    const adminPasswordHash = await User.hashPassword(env.SEED_ADMIN_PASSWORD);
    adminUser = await User.create({
      name: env.SEED_ADMIN_NAME,
      email: adminEmail,
      phone: env.SEED_ADMIN_PHONE.trim(),
      passwordHash: adminPasswordHash,
      role: ROLES.ADMIN,
      isActive: true,
    });
    logger.info('Admin account created', { email: adminEmail });
  } else {
    logger.info('Admin account already exists (skipped)', { email: adminEmail });
  }

  // 3. Five instruments
  const instrumentMap = new Map();
  for (const item of SEED_INSTRUMENTS) {
    const doc = await Instrument.findOneAndUpdate(
      { slug: item.slug },
      { $setOnInsert: item },
      { upsert: true, new: true }
    );
    instrumentMap.set(item.slug, doc);
  }
  logger.info(`Instruments ensured: ${instrumentMap.size}`);

  // 4. Five independent rooms
  let roomsCreated = 0;
  for (const roomDef of SEED_ROOMS) {
    const supportedInstruments = roomDef.supportedInstrumentSlugs
      .map((slug) => instrumentMap.get(slug)?._id)
      .filter(Boolean);

    const existingRoom = await Room.findOne({ code: roomDef.code });
    if (!existingRoom) {
      await Room.create({
        name: roomDef.name,
        code: roomDef.code,
        capacity: roomDef.capacity,
        supportedInstruments,
        operatingStartMinutes: STUDIO_DEFAULTS.EVENING_START_MINUTES,
        operatingEndMinutes: STUDIO_DEFAULTS.CLOSING_MINUTES,
        floor: roomDef.floor,
        notes: roomDef.notes,
        isActive: true,
      });
      roomsCreated += 1;
    }
  }
  logger.info(`Rooms ensured: ${SEED_ROOMS.length} total (${roomsCreated} newly created)`);

  // 5. Ten sample teachers (2 per instrument)
  const teacherPasswordHash = await User.hashPassword(env.SEED_TEACHER_PASSWORD);
  let teachersCreated = 0;

  for (const t of SEED_TEACHERS) {
    const instrument = instrumentMap.get(t.instrumentSlug);
    if (!instrument) {
      throw new Error(`Instrument not found for seed teacher ${t.name}: ${t.instrumentSlug}`);
    }

    let user = await User.findOne({ email: t.email });
    if (!user) {
      user = await User.create({
        name: t.name,
        email: t.email,
        phone: t.phone,
        passwordHash: teacherPasswordHash,
        role: ROLES.TEACHER,
        isActive: true,
      });
      teachersCreated += 1;
    }

    await TeacherProfile.findOneAndUpdate(
      { userId: user._id },
      {
        $setOnInsert: {
          userId: user._id,
          instruments: [instrument._id],
          specialization: t.specialization,
          experienceYears: t.experienceYears,
          workingDays: t.workingDays,
          maxBatchesPerDay: STUDIO_DEFAULTS.TEACHER_BATCHES_PER_WORKING_DAY,
          maxStudentsPerDay: STUDIO_DEFAULTS.MAX_STUDENTS_PER_TEACHER_PER_DAY,
          isActive: true,
        },
      },
      { upsert: true, new: true }
    );
  }
  logger.info(`Teachers ensured: ${SEED_TEACHERS.length} total (${teachersCreated} newly created)`);

  logger.info('StudioFlow seed completed successfully.');
}

runSeed()
  .catch((err) => {
    logger.error('Seed failed', { message: err.message });
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDB();
  });

