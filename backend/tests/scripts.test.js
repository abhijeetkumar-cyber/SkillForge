/**
 * Phase 1: the password helper, the create-admin script and the demo seed.
 */

const { startTestDb, clearTestDb, stopTestDb } = require('./helpers/testDb');
const { User, Department, Counter, Settings, TrainerAssignment } = require('../src/models');
const { hashPassword, verifyPassword, passwordProblem } = require('../src/utils/password');
const { createAdmin } = require('../scripts/create-admin');
const { seedDev, DEMO_PASSWORD } = require('../scripts/seed-dev');

beforeAll(startTestDb);
beforeEach(clearTestDb);
afterAll(stopTestDb);

describe('password helper', () => {
  test('hashes and verifies; the hash is not the password', async () => {
    const hash = await hashPassword('Secret123');
    expect(hash).not.toContain('Secret123');
    expect(hash).toMatch(/^\$2[aby]\$/); // the bcrypt format
    expect(await verifyPassword('Secret123', hash)).toBe(true);
    expect(await verifyPassword('secret123', hash)).toBe(false);
    expect(await verifyPassword(undefined, hash)).toBe(false);
  });

  test('the same rule as the frontend: 8–72, a letter and a number', () => {
    expect(passwordProblem('Short1')).toMatch(/8 or more/);
    expect(passwordProblem('onlyletters')).toMatch(/letter and one number/);
    expect(passwordProblem('12345678')).toMatch(/letter and one number/);
    expect(passwordProblem('a1' + 'x'.repeat(71))).toMatch(/72 or fewer/);
    expect(passwordProblem('Password123')).toBeNull();
  });
});

describe('createAdmin', () => {
  const input = { name: 'Priya Nair', email: 'Priya@Company.com', password: 'Strong123', departmentName: 'People and Culture', jobTitle: 'L&D Lead' };

  test('creates an admin, the department and the first employee id', async () => {
    const user = await createAdmin(input);
    expect(user).toMatchObject({ role: 'admin', email: 'priya@company.com', employeeId: 'SF-1001', status: 'active' });

    const saved = await User.findById(user._id).select('+passwordHash');
    expect(await verifyPassword('Strong123', saved.passwordHash)).toBe(true);
    expect(await Department.countDocuments({ name: 'People and Culture' })).toBe(1);
  });

  test('re-uses an existing department (any capitals) and refuses a second account for one email', async () => {
    await Department.create({ name: 'People and Culture' });
    await createAdmin({ ...input, departmentName: 'people and culture' });
    expect(await Department.countDocuments()).toBe(1);

    await expect(createAdmin(input)).rejects.toThrow('already exists');
  });

  test('a weak password or a missing field saves nothing and uses no employee id', async () => {
    await expect(createAdmin({ ...input, password: 'weak' })).rejects.toThrow('8 or more');
    await expect(createAdmin({ ...input, jobTitle: '' })).rejects.toThrow();
    expect(await User.countDocuments()).toBe(0);
    expect(await Counter.findById('employeeId')).toBeNull();
  });
});

describe('seedDev', () => {
  const devConfig = { isProduction: false };

  test('seeds the frontend demo people, teams and trainers', async () => {
    const counts = await seedDev({ config: devConfig });
    expect(counts).toEqual({ departments: 5, users: 10 });

    const trainee = await User.findOne({ email: 'employee@skillforge.dev' }).select('+passwordHash');
    const manager = await User.findOne({ email: 'manager@skillforge.dev' });
    const trainer = await User.findOne({ email: 'trainer@skillforge.dev' });
    expect(trainee).toMatchObject({ role: 'employee', employeeId: 'SF-1006' });
    expect(trainee.managerId).toEqual(manager._id);
    expect(trainee.trainerId).toEqual(trainer._id);
    expect(trainer.managerId).toEqual(manager._id);
    expect(await verifyPassword(DEMO_PASSWORD, trainee.passwordHash)).toBe(true);

    // Karan has no trainer; the other four trainees have a history row.
    expect(await TrainerAssignment.countDocuments({ isCurrent: true })).toBe(4);
    expect((await Settings.getSettings()).inviteValidDays).toBe(7);
    // The next person gets SF-1011.
    expect(await Counter.nextEmployeeId()).toBe('SF-1011');
  });

  test('refuses a database that has users, unless reset', async () => {
    await seedDev({ config: devConfig });
    await expect(seedDev({ config: devConfig })).rejects.toThrow('already has users');
    await expect(seedDev({ config: devConfig, reset: true })).resolves.toEqual({ departments: 5, users: 10 });
    expect(await User.countDocuments()).toBe(10);
  });

  test('--add puts the demo people next to the people already there', async () => {
    // A company with its own first admin (SF-1001) in a department that the demo also has (another case).
    const people = await Department.create({ name: 'people AND culture' });
    const own = await createAdmin({ name: 'Own Admin', email: 'own@example.com', password: 'Owner-2026x', departmentName: 'Administration', jobTitle: 'Head of L&D' });
    await expect(seedDev({ config: devConfig })).rejects.toThrow('--add');

    await expect(seedDev({ config: devConfig, add: true })).resolves.toEqual({ departments: 4, users: 10 });
    expect(await User.countDocuments()).toBe(11);
    expect((await User.findById(own.id ?? own._id)).employeeId).toBe('SF-1001');
    // The demo people get the next free ids, in order; Priya (the demo admin) is first.
    expect((await User.findOne({ email: 'admin@skillforge.dev' })).employeeId).toBe('SF-1002');
    expect((await User.findOne({ email: 'deepak.joshi@skillforge.dev' })).employeeId).toBe('SF-1011');
    expect(await Counter.nextEmployeeId()).toBe('SF-1012');
    // The department with the same name is reused, not made twice.
    expect((await User.findOne({ email: 'admin@skillforge.dev' })).departmentId).toEqual(people._id);
    expect(await Department.countDocuments()).toBe(6);
    // Teams and trainers are linked as in a fresh seed.
    const trainee = await User.findOne({ email: 'employee@skillforge.dev' });
    expect(trainee.trainerId).toEqual((await User.findOne({ email: 'trainer@skillforge.dev' }))._id);
    expect(await TrainerAssignment.countDocuments({ isCurrent: true })).toBe(4);

    // A second --add changes nothing.
    await expect(seedDev({ config: devConfig, add: true })).rejects.toThrow('already in this database');
    expect(await User.countDocuments()).toBe(11);
    await expect(seedDev({ config: devConfig, add: true, reset: true })).rejects.toThrow('not both');
  });

  test('never runs in production', async () => {
    await expect(seedDev({ config: { isProduction: true }, reset: true })).rejects.toThrow('never runs in production');
    await expect(seedDev({ config: { isProduction: true }, add: true })).rejects.toThrow('never runs in production');
    expect(await User.countDocuments()).toBe(0);
  });
});
