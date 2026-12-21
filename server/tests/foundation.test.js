const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const { STUDIO_DEFAULTS } = require('../src/config/constants');
const { loadEnv, validateServerEnv, validateSeedEnv } = require('../src/config/env');
const { isWithinStudioHours, minutesToTime12, minutesToTime24 } = require('../src/utils/time');
const User = require('../src/models/User');
const Instrument = require('../src/models/Instrument');
const Room = require('../src/models/Room');
const TeacherProfile = require('../src/models/TeacherProfile');
const StudentProfile = require('../src/models/StudentProfile');
const StudioSettings = require('../src/models/StudioSettings');

describe('Studio constants & time helpers', () => {
  it('enforces finalized StudioFlow business constants', () => {
    assert.equal(STUDIO_DEFAULTS.TIMEZONE, 'Asia/Kolkata');
    assert.equal(STUDIO_DEFAULTS.EVENING_START_MINUTES, 900); // 3:00 PM
    assert.equal(STUDIO_DEFAULTS.CLOSING_MINUTES, 1260); // 9:00 PM
    assert.equal(STUDIO_DEFAULTS.MAX_STUDENTS_PER_BATCH, 2);
    assert.equal(STUDIO_DEFAULTS.TEACHER_BATCHES_PER_WORKING_DAY, 2);
    assert.equal(STUDIO_DEFAULTS.MAX_STUDENTS_PER_TEACHER_PER_DAY, 4);
    assert.equal(STUDIO_DEFAULTS.REGULAR_CLASSES_PER_MONTH, 8);
    assert.equal(STUDIO_DEFAULTS.MAX_COMPENSATIONS_PER_MONTH, 2);
    assert.equal(STUDIO_DEFAULTS.COMPENSATION_CAP_SCOPE, 'per_student');
  });

  it('formats minutes accurately', () => {
    assert.equal(minutesToTime24(900), '15:00');
    assert.equal(minutesToTime24(1260), '21:00');
    assert.equal(minutesToTime12(900), '3:00 PM');
    assert.equal(minutesToTime12(1050), '5:30 PM');
    assert.equal(minutesToTime12(1260), '9:00 PM');
  });

  it('accepts only slots strictly within 3:00 PM – 9:00 PM', () => {
    assert.equal(isWithinStudioHours(900, 960), true);
    assert.equal(isWithinStudioHours(1200, 1260), true);
    assert.equal(isWithinStudioHours(899, 960), false); // before 3 PM
    assert.equal(isWithinStudioHours(1200, 1261), false); // after 9 PM
    assert.equal(isWithinStudioHours(960, 960), false); // zero duration
    assert.equal(isWithinStudioHours(1020, 960), false); // reversed
  });
});

describe('Environment validation', () => {
  it('fails fast when server secrets or MONGO_URI are missing', () => {
    const cfg = loadEnv({});
    assert.throws(() => validateServerEnv(cfg), /MONGO_URI/);
    assert.throws(() => validateServerEnv(cfg), /JWT_ACCESS_SECRET/);
    assert.throws(() => validateServerEnv(cfg), /JWT_REFRESH_SECRET/);
  });

  it('fails fast when seed credentials are missing', () => {
    const cfg = loadEnv({});
    assert.throws(() => validateSeedEnv(cfg), /SEED_ADMIN_EMAIL/);
    assert.throws(() => validateSeedEnv(cfg), /SEED_ADMIN_PASSWORD/);
    assert.throws(() => validateSeedEnv(cfg), /SEED_TEACHER_PASSWORD/);
  });
});

async function getValidationError(doc) {
  try {
    await doc.validate();
    return null;
  } catch (err) {
    return err;
  }
}

describe('Mongoose model validations', () => {
  it('validates User role, email, and strips sensitive fields from JSON', async () => {
    const bad = new User({
      name: 'Test',
      email: 'not-an-email',
      phone: '123',
      passwordHash: 'hash',
      role: 'superadmin',
    });
    const err = await getValidationError(bad);
    assert.ok(err.errors.email);
    assert.ok(err.errors.phone);
    assert.ok(err.errors.role);

    const good = new User({
      name: 'Aarav Menon',
      email: 'aarav@studioflow.local',
      phone: '+919000000101',
      passwordHash: 'secret-hash',
      refreshTokenHash: 'refresh-hash',
      role: 'teacher',
    });
    assert.equal(await getValidationError(good), null);
    const json = good.toJSON();
    assert.equal('passwordHash' in json, false);
    assert.equal('refreshTokenHash' in json, false);
  });

  it('auto-generates Instrument slug from name', async () => {
    const inst = new Instrument({
      name: 'Acoustic Guitar',
      defaultMonthlyFee: 2500,
    });
    await inst.validate();
    assert.equal(inst.slug, 'acoustic-guitar');
  });

  it('enforces Room capacity <= 2 and hours within 3 PM – 9 PM', async () => {
    const badRoom = new Room({
      name: 'Room X',
      code: 'RM-999',
      capacity: 4,
      operatingStartMinutes: 840, // 2:00 PM
      operatingEndMinutes: 1320, // 10:00 PM
    });
    const err = await getValidationError(badRoom);
    assert.ok(err.errors.capacity);
    assert.ok(err.errors.operatingStartMinutes);
    assert.ok(err.errors.operatingEndMinutes);

    const goodRoom = new Room({ name: 'Room A', code: 'RM-101' });
    assert.equal(await getValidationError(goodRoom), null);
  });

  it('enforces TeacherProfile instrument requirement and daily limits', async () => {
    const bad = new TeacherProfile({
      userId: new mongoose.Types.ObjectId(),
      instruments: [],
      maxBatchesPerDay: 3,
      maxStudentsPerDay: 6,
    });
    const err = await getValidationError(bad);
    assert.ok(err.errors.instruments);
    assert.ok(err.errors.maxBatchesPerDay);
    assert.ok(err.errors.maxStudentsPerDay);
  });

  it('validates StudentProfile guardian phone format', async () => {
    const bad = new StudentProfile({
      userId: new mongoose.Types.ObjectId(),
      guardianPhone: 'abc',
    });
    const err = await getValidationError(bad);
    assert.ok(err.errors.guardianPhone);

    const good = new StudentProfile({
      userId: new mongoose.Types.ObjectId(),
      guardianName: 'Parent Name',
      guardianPhone: '+919876543210',
    });
    assert.equal(await getValidationError(good), null);
  });

  it('enforces StudioSettings evening window and monthly caps', async () => {
    const defaults = new StudioSettings();
    assert.equal(await getValidationError(defaults), null);
    assert.equal(defaults.eveningStartMinutes, 900);
    assert.equal(defaults.closingMinutes, 1260);
    assert.equal(defaults.regularClassesPerMonth, 8);
    assert.equal(defaults.maxCompensationsPerMonth, 2);

    const bad = new StudioSettings({
      eveningStartMinutes: 800,
      closingMinutes: 1300,
      maxStudentsPerBatch: 3,
      maxCompensationsPerMonth: 5,
    });
    const err = await getValidationError(bad);
    assert.ok(err.errors.eveningStartMinutes);
    assert.ok(err.errors.closingMinutes);
    assert.ok(err.errors.maxStudentsPerBatch);
    assert.ok(err.errors.maxCompensationsPerMonth);
  });
});
