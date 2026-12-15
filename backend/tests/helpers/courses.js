/**
 * Test helpers for the course builder (Phase 4): form bodies like the ones the
 * React forms send (numbers as text, lists as text), and a course that is
 * ready to publish.
 */

const BASE = '/api/manage/courses';

/** The Create course form. */
const courseBody = (overrides = {}) => ({
  title: 'Git Basics',
  description: 'Learn the everyday Git commands that a team uses.',
  categoryId: 'software-engineering',
  level: 'beginner',
  durationMinutes: '90',
  objectives: 'Make a commit\n\nOpen a branch\n',
  prerequisites: '',
  tags: 'git, Git, version control',
  certificateValidMonths: '',
  ...overrides,
});

const lessonBody = (overrides = {}) => ({
  type: 'lesson',
  title: 'What Git does',
  minutes: '10',
  content: 'Git keeps the history of your files.\n\nEach commit is a snapshot of the whole project.',
  ...overrides,
});

const quizBody = (overrides = {}) => ({
  type: 'quiz',
  title: 'Final quiz',
  minutes: '10',
  passPercent: '70',
  questions: [
    { kind: 'multiple-choice', text: 'Which command saves a snapshot?', options: ['git commit', 'git push', ''], answerIndex: '0' },
    { kind: 'true-false', text: 'Git is a distributed system.', answerIndex: 0 },
    { kind: 'short-answer', text: 'Explain what a branch is.', guidance: 'Mentions a pointer to a commit.' },
  ],
  ...overrides,
});

const assignmentBody = (overrides = {}) => ({
  type: 'assignment',
  title: 'Final assignment',
  minutes: '30',
  prompt: 'Make a repository with three commits and one branch.',
  marks: '100',
  passPercent: '70',
  formats: ['text', 'link'],
  ...overrides,
});

/** The module (by title) of a builder course. */
const moduleNamed = (builder, title) => builder.modules.find((module) => module.title === title);
const finalModule = (builder) => builder.modules.find((module) => module.isFinal);
/** Every activity of a builder course, in order. */
const allActivities = (builder) => builder.modules.flatMap((module) => module.activities);

/**
 * Makes a course that can be published: one module with one lesson, and the final
 * quiz and assignment. Returns { courseId, moduleId, lessonId, quizId, assignmentId, builder }.
 */
async function makeReadyCourse(agent, overrides = {}) {
  const { body: created } = await agent.post(BASE).send(courseBody(overrides)).expect(201);
  const courseId = created.course.id;
  const { body: withModule } = await agent.post(`${BASE}/${courseId}/modules`).send({ title: 'Getting started', description: '' }).expect(201);
  const moduleId = moduleNamed(withModule, 'Getting started').id;
  const finalId = finalModule(withModule).id;
  const lesson = await agent.post(`${BASE}/${courseId}/modules/${moduleId}/activities`).send(lessonBody()).expect(201);
  const quiz = await agent.post(`${BASE}/${courseId}/modules/${finalId}/activities`).send(quizBody()).expect(201);
  const assignment = await agent.post(`${BASE}/${courseId}/modules/${finalId}/activities`).send(assignmentBody()).expect(201);
  return {
    courseId,
    moduleId,
    finalId,
    lessonId: lesson.body.createdId,
    quizId: quiz.body.createdId,
    assignmentId: assignment.body.createdId,
    builder: assignment.body,
  };
}

/** A ready course, published (Phase 6: only published courses can be assigned). Same answer as makeReadyCourse. */
async function makePublishedCourse(agent, overrides = {}) {
  const course = await makeReadyCourse(agent, overrides);
  await agent.post(`${BASE}/${course.courseId}/publish`).expect(200);
  return course;
}

module.exports = { BASE, courseBody, lessonBody, quizBody, assignmentBody, moduleNamed, finalModule, allActivities, makeReadyCourse, makePublishedCourse };
