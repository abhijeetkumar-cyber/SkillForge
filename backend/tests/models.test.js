/**
 * Phase 1: the models enforce their rules in the database.
 * Each test starts from an empty in-memory database (clearTestDb).
 */

const mongoose = require('mongoose');
const { startTestDb, clearTestDb, stopTestDb } = require('./helpers/testDb');
const {
  User,
  Session,
  Invitation,
  Department,
  Settings,
  Counter,
  TrainerAssignment,
  AuditLog,
  Course,
  CourseDraft,
  Module,
  Activity,
} = require('../src/models');

beforeAll(startTestDb);
beforeEach(clearTestDb);
afterAll(stopTestDb);

const oid = () => new mongoose.Types.ObjectId();

/** A valid user; pass fields to change some of them. */
function userData(fields = {}) {
  return {
    name: 'Test Person',
    email: 'test.person@skillforge.dev',
    passwordHash: 'not-a-real-hash',
    role: 'admin',
    departmentId: oid(),
    jobTitle: 'Tester',
    employeeId: 'SF-2001',
    ...fields,
  };
}

/** The error a promise throws (fails the test if it does not throw). */
async function errorOf(promise) {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error('Expected an error, but the call succeeded');
}

describe('User', () => {
  test('stores the email in lower case and never shows passwordHash', async () => {
    const user = await User.create(userData({ email: '  Test.Person@SkillForge.dev ' }));
    expect(user.email).toBe('test.person@skillforge.dev');

    // A normal query leaves the hash out (select: false).
    const found = await User.findById(user._id);
    expect(found.passwordHash).toBeUndefined();

    // Even when a query selects it, the JSON for the browser does not have it.
    const withHash = await User.findById(user._id).select('+passwordHash');
    expect(withHash.passwordHash).toBe('not-a-real-hash');
    const json = withHash.toJSON();
    expect(json.passwordHash).toBeUndefined();
    expect(json.id).toBe(String(user._id));
    expect(json._id).toBeUndefined();
    expect(json.__v).toBeUndefined();
  });

  test('one account per email, whatever the capitals', async () => {
    await User.create(userData());
    const error = await errorOf(User.create(userData({ email: 'TEST.PERSON@skillforge.dev', employeeId: 'SF-2002' })));
    expect(error.code).toBe(11000);
  });

  test('employee ids are unique and follow the SF-1234 format', async () => {
    await User.create(userData());
    const duplicate = await errorOf(User.create(userData({ email: 'other@skillforge.dev' })));
    expect(duplicate.code).toBe(11000);

    const badFormat = await errorOf(User.create(userData({ email: 'x@skillforge.dev', employeeId: 'ABC' })));
    expect(badFormat.errors.employeeId).toBeDefined();
  });

  test('a trainee needs a manager, and only trainees have a trainer', async () => {
    const noManager = await errorOf(User.create(userData({ role: 'employee' })));
    expect(noManager.errors.managerId.message).toBe('A trainee needs a manager.');

    const trainerOnManager = await errorOf(User.create(userData({ role: 'manager', trainerId: oid() })));
    expect(trainerOnManager.errors.trainerId.message).toBe('Only a trainee can have a trainer.');

    await expect(User.create(userData({ role: 'employee', managerId: oid(), trainerId: oid() }))).resolves.toBeDefined();
  });

  test('refuses an unknown role', async () => {
    const error = await errorOf(User.create(userData({ role: 'superuser' })));
    expect(error.errors.role).toBeDefined();
  });
});

describe('Session', () => {
  test('hides tokenHash and has a TTL index on expiresAt', async () => {
    const session = await Session.create({
      tokenHash: 'abc',
      userId: oid(),
      expiresAt: new Date(Date.now() + 1000),
      absoluteExpiresAt: new Date(Date.now() + 2000),
    });
    expect(session.toJSON().tokenHash).toBeUndefined();

    const indexes = await Session.collection.indexes();
    const ttl = indexes.find((index) => index.key.expiresAt === 1);
    expect(ttl.expireAfterSeconds).toBe(0);
  });
});

describe('Invitation', () => {
  const inviteData = (fields = {}) => ({
    email: 'new.person@skillforge.dev',
    name: 'New Person',
    role: 'trainer',
    departmentId: oid(),
    jobTitle: 'Trainer',
    invitedById: oid(),
    tokenHash: `hash-${Math.random()}`,
    expiresAt: new Date(Date.now() + 7 * 86_400_000),
    ...fields,
  });

  test('only one PENDING invite per email; accepted or revoked ones do not count', async () => {
    await Invitation.create(inviteData({ status: 'revoked' }));
    await Invitation.create(inviteData({ status: 'accepted' }));
    await Invitation.create(inviteData());
    const error = await errorOf(Invitation.create(inviteData()));
    expect(error.code).toBe(11000);
  });

  test('statusAt() shows "expired" for a pending invite past its date', async () => {
    const invite = new Invitation(inviteData({ expiresAt: new Date(Date.now() - 1000) }));
    expect(invite.statusAt()).toBe('expired');
    invite.status = 'revoked';
    expect(invite.statusAt()).toBe('revoked');
  });

  test('a trainee invite needs a manager, and hides tokenHash', async () => {
    const error = await errorOf(Invitation.create(inviteData({ role: 'employee' })));
    expect(error.errors.managerId).toBeDefined();
    const invite = await Invitation.create(inviteData());
    expect(invite.toJSON().tokenHash).toBeUndefined();
  });
});

describe('Department, Settings, Counter', () => {
  test('department names are unique without regard to capitals', async () => {
    await Department.create({ name: 'Sales' });
    const error = await errorOf(Department.create({ name: 'sales' }));
    expect(error.code).toBe(11000);
  });

  test('getSettings() creates one document with the defaults, and keeps changes', async () => {
    const first = await Settings.getSettings();
    expect(first.toJSON()).toMatchObject({ id: 'company', inviteValidDays: 7, fallingBehindIdleDays: 14 });

    first.inviteValidDays = 10;
    await first.save();
    await Settings.getSettings();
    const again = await Settings.getSettings();
    expect(again.inviteValidDays).toBe(10);
    expect(await Settings.countDocuments()).toBe(1);
  });

  test('settings stay inside the frontend limits', async () => {
    const error = await errorOf(Settings.create({ inviteValidDays: 31 }));
    expect(error.errors.inviteValidDays).toBeDefined();
  });

  test('nextEmployeeId() starts at SF-1001 and never repeats, even at the same moment', async () => {
    expect(await Counter.nextEmployeeId()).toBe('SF-1001');
    // Twenty calls at the same time: twenty different ids.
    const ids = await Promise.all(Array.from({ length: 20 }, () => Counter.nextEmployeeId()));
    expect(new Set(ids).size).toBe(20);
    expect(ids).not.toContain('SF-1001');
  });
});

describe('TrainerAssignment and AuditLog', () => {
  test('only one CURRENT trainer per trainee; ended rows are history', async () => {
    const traineeId = oid();
    await TrainerAssignment.create({ traineeId, trainerId: oid(), isCurrent: false, endedAt: new Date() });
    await TrainerAssignment.create({ traineeId, trainerId: oid() });
    const error = await errorOf(TrainerAssignment.create({ traineeId, trainerId: oid() }));
    expect(error.code).toBe(11000);
  });

  test('audit rows are deleted after one year (TTL index)', async () => {
    await AuditLog.create({ action: 'test.run' });
    const indexes = await AuditLog.collection.indexes();
    expect(indexes.find((index) => index.key.at === 1).expireAfterSeconds).toBe(365 * 24 * 60 * 60);
  });
});

describe('Course, Module, CourseDraft', () => {
  const courseData = (fields = {}) => ({ title: 'Git for Teams', categoryId: 'software-engineering', trainerId: oid(), ...fields });

  test('a new course is a draft; titles are unique without regard to capitals', async () => {
    const course = await Course.create(courseData());
    expect(course.status).toBe('draft');
    const error = await errorOf(Course.create(courseData({ title: 'GIT FOR TEAMS' })));
    expect(error.code).toBe(11000);
  });

  test('refuses an unknown category and more than 10 tags', async () => {
    const error = await errorOf(Course.create(courseData({ categoryId: 'cooking' })));
    expect(error.errors.categoryId).toBeDefined();
    const tags = await errorOf(Course.create(courseData({ tags: Array.from({ length: 11 }, (_, i) => `t${i}`) })));
    expect(tags.errors.tags).toBeDefined();
  });

  test('module positions are unique per course, with at most one final module', async () => {
    const courseId = oid();
    await Module.create({ courseId, order: 1, title: 'Basics' });
    expect((await errorOf(Module.create({ courseId, order: 1, title: 'Again' }))).code).toBe(11000);
    await Module.create({ courseId, order: 2, title: 'Final assessment', isFinal: true });
    expect((await errorOf(Module.create({ courseId, order: 3, title: 'Second final', isFinal: true }))).code).toBe(11000);
  });

  test('one draft per course; an empty draft is allowed', async () => {
    const courseId = oid();
    const draft = await CourseDraft.create({ courseId });
    expect(draft.toJSON().course).toEqual({});
    expect((await errorOf(CourseDraft.create({ courseId }))).code).toBe(11000);
  });
});

describe('Activity (one collection, five types)', () => {
  const base = (fields = {}) => ({ courseId: oid(), moduleId: oid(), order: 1, title: 'An activity', ...fields });
  const quizData = (fields = {}) =>
    base({
      questions: [
        { id: 'q1', text: 'What does git commit do?', options: ['Saves a snapshot', 'Deletes a branch'], answerIndex: 0 },
        { id: 'q2', kind: 'true-false', text: 'A branch is a pointer.', options: ['True', 'False'], answerIndex: 0 },
      ],
      ...fields,
    });

  test('each type saves with its own type value in the same collection', async () => {
    const courseId = oid();
    await Activity.Lesson.create(base({ courseId, order: 1, content: ['First paragraph.'] }));
    await Activity.Video.create(base({ courseId, order: 2, durationSeconds: 90 }));
    await Activity.Quiz.create(quizData({ courseId, order: 3 }));
    await Activity.Assignment.create(base({ courseId, order: 4, prompt: 'Write a short plan for the release.' }));
    await Activity.Practical.create(base({ courseId, order: 5, prompt: 'Open a pull request in the sandbox.' }));

    const types = (await Activity.find({ courseId }).sort('order')).map((activity) => activity.type);
    expect(types).toEqual(['lesson', 'video', 'quiz', 'assignment', 'practical']);
    expect(Activity.forType('quiz')).toBe(Activity.Quiz);
  });

  test('SECURITY: quiz answers are left out unless asked for', async () => {
    const quiz = await Activity.Quiz.create(quizData());

    // Every way a page could load activities: base model, sub-model, a list, lean, a few fields.
    const loads = [
      await Activity.findById(quiz._id),
      await Activity.Quiz.findById(quiz._id),
      (await Activity.find({ courseId: quiz.courseId }))[0],
      await Activity.findOne({ courseId: quiz.courseId }).lean(),
      await Activity.findById(quiz._id).select('title questions'),
    ];
    for (const [index, loaded] of loads.entries()) {
      expect({ index, answer: loaded.questions[0].answerIndex }).toEqual({ index, answer: undefined });
      const json = typeof loaded.toJSON === 'function' ? loaded.toJSON() : loaded;
      expect(JSON.stringify(json)).not.toContain('answerIndex');
    }

    // Only a query that names the answers gets them (the quiz-marking code).
    const forMarking = await Activity.findById(quiz._id).select('+questions.answerIndex');
    expect(forMarking.questions.map((question) => question.answerIndex)).toEqual([0, 0]);
    const forMarkingQuiz = await Activity.Quiz.findById(quiz._id).select('+questions.answerIndex').lean();
    expect(forMarkingQuiz.questions[1].answerIndex).toBe(0);
  });

  test('question rules: options per kind, the answer among the options, 1–30 questions', async () => {
    const oneOption = await errorOf(Activity.Quiz.create(quizData({ questions: [{ id: 'q1', text: 'Only one option?', options: ['A'], answerIndex: 0 }] })));
    expect(oneOption.message).toContain('2 to 6 options');

    const wrongAnswer = await errorOf(Activity.Quiz.create(quizData({ questions: [{ id: 'q1', text: 'Which one?', options: ['A', 'B'], answerIndex: 5 }] })));
    expect(wrongAnswer.message).toContain('one of the options');

    const badTrueFalse = await errorOf(Activity.Quiz.create(quizData({ questions: [{ id: 'q1', kind: 'true-false', text: 'Yes or no?', options: ['Yes', 'No'] }] })));
    expect(badTrueFalse.message).toContain('True and False');

    expect((await errorOf(Activity.Quiz.create(quizData({ questions: [] })))).errors.questions).toBeDefined();

    // A short-answer question has no options and no answer: a trainer reviews it.
    await expect(Activity.Quiz.create(quizData({ questions: [{ id: 'q1', kind: 'short-answer', text: 'Explain a rebase.' }] }))).resolves.toBeDefined();
  });

  test('material rules: links need http(s), notes need text, files need a file', async () => {
    const badLink = await errorOf(Activity.Lesson.create(base({ materials: [{ kind: 'link', title: 'Docs', url: 'javascript:alert(1)' }] })));
    expect(badLink.message).toContain('http');

    const emptyNote = await errorOf(Activity.Lesson.create(base({ materials: [{ kind: 'note', title: 'Note', text: 'hi' }] })));
    expect(emptyNote.message).toContain('5 or more');

    const noFile = await errorOf(Activity.Lesson.create(base({ materials: [{ kind: 'pdf', title: 'Slides' }] })));
    expect(noFile.message).toContain('uploaded file');

    const lesson = await Activity.Lesson.create(base({ materials: [{ kind: 'link', title: 'Docs', url: 'https://git-scm.com/doc' }] }));
    const material = lesson.toJSON().materials[0];
    expect(material.id).toEqual(expect.any(String));
    expect(material._id).toBeUndefined();
  });

  test('hand-in work needs a prompt and at least one format; positions are unique per course', async () => {
    const noPrompt = await errorOf(Activity.Assignment.create(base()));
    expect(noPrompt.errors.prompt).toBeDefined();
    const noFormat = await errorOf(Activity.Assignment.create(base({ prompt: 'Write the plan.', formats: [] })));
    expect(noFormat.errors.formats).toBeDefined();

    const courseId = oid();
    await Activity.Lesson.create(base({ courseId }));
    expect((await errorOf(Activity.Video.create(base({ courseId })))).code).toBe(11000);
  });
});
