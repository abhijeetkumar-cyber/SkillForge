/**
 * Test helpers for Phase 7 (course learning and reviews).
 *
 * makeLab() builds and publishes "Learning Lab", a course with one of each kind of work:
 *   Basics:  a lesson with a YouTube link, an uploaded 20-second video
 *   Final:   a quiz (2 marked questions, 2 tries), an assignment (text or a file, 10 marks, due 7 days after the start)
 *
 * The server's timers (reading time, video heartbeats) count real seconds. Instead of waiting,
 * the tests move the saved times back (rewind), as if the trainee had spent that long.
 */

const { ActivityProgress } = require('../../src/models');
const { BASE, courseBody, lessonBody, quizBody, assignmentBody, moduleNamed, finalModule } = require('./courses');
const { uploadFile, BYTES } = require('./files');

// A written answer that passes the "real answer" check (120+ characters, 20+ words).
const GOOD_ANSWER =
  'I made a repository with three commits and one feature branch. Each commit has a short message that says what changed and why it changed for the team.';

const VIDEO_SECONDS = 20;

/** Builds and publishes Learning Lab with the trainer's agent. Returns the ids. */
async function makeLab(app, trainer, { title = 'Learning Lab', maxAttempts = '2' } = {}) {
  const { body: created } = await trainer.post(BASE).send(courseBody({ title, certificateValidMonths: '12' })).expect(201);
  const courseId = created.course.id;
  const { body: withModule } = await trainer.post(`${BASE}/${courseId}/modules`).send({ title: 'Basics', description: '' }).expect(201);
  const moduleId = moduleNamed(withModule, 'Basics').id;
  const finalId = finalModule(withModule).id;
  const add = async (target, body) => (await trainer.post(`${BASE}/${courseId}/modules/${target}/activities`).send(body).expect(201)).body.createdId;

  const lessonId = await add(moduleId, lessonBody({ title: 'Read me', videoUrl: 'https://youtu.be/dQw4w9WgXcQ' }));
  const video = await uploadFile(app, trainer, { kind: 'video', name: 'demo.mp4', bytes: BYTES.mp4, mimeType: 'video/mp4' });
  const videoId = await add(moduleId, { type: 'video', title: 'Watch the demo', minutes: '5', videoFileId: video.id, durationSeconds: String(VIDEO_SECONDS) });
  const quizId = await add(
    finalId,
    quizBody({
      maxAttempts,
      questions: [
        { kind: 'multiple-choice', text: 'Which command saves a snapshot?', options: ['git commit', 'git push'], answerIndex: '0' },
        { kind: 'true-false', text: 'Git is a distributed system.', answerIndex: 0 },
      ],
    }),
  );
  const assignmentId = await add(finalId, assignmentBody({ formats: ['text', 'file'], marks: '10', dueInDays: '7' }));
  await trainer.post(`${BASE}/${courseId}/publish`).expect(200);
  return { courseId, moduleId, finalId, lessonId, videoId, quizId, assignmentId, videoFileId: video.id };
}

/** Moves the saved open time (and the last heartbeat) of an activity back by `seconds`. */
async function rewind(user, activityId, seconds) {
  const row = await ActivityProgress.findOne({ userId: user._id, activityId });
  if (!row) return;
  const back = (date) => (date ? new Date(date.getTime() - seconds * 1000) : date);
  row.startedAt = back(row.startedAt);
  row.lastBeatAt = back(row.lastBeatAt);
  await row.save();
}

const open = (agent, activityId) => agent.post(`/api/activities/${activityId}/open`);
const complete = (agent, activityId, evidence = {}) => agent.post(`/api/activities/${activityId}/complete`).send(evidence);
const beat = (agent, activityId, body = {}) => agent.post(`/api/activities/${activityId}/progress`).send(body);

/** The lesson, done properly: open, read long enough, start the video link, reach the end. */
async function finishLesson(agent, user, lab) {
  await open(agent, lab.lessonId).expect(200);
  await rewind(user, lab.lessonId, 30);
  await agent.post(`/api/activities/${lab.lessonId}/video-opened`).expect(200);
  return complete(agent, lab.lessonId, { reachedEnd: true }).expect(200);
}

/** The video, done: open, then the server's count is set as if the trainee had watched it all. */
async function finishVideo(agent, user, lab) {
  await open(agent, lab.videoId).expect(200);
  await ActivityProgress.updateOne({ userId: user._id, activityId: lab.videoId }, { $set: { watchedSeconds: VIDEO_SECONDS } });
  await rewind(user, lab.videoId, 60);
  return complete(agent, lab.videoId, {}).expect(200);
}

/** The quiz ids and the right answers (the course was built with answer 0 for both questions). */
async function quizAnswers(agent, lab, { right = true } = {}) {
  const { body } = await open(agent, lab.quizId).expect(200);
  return Object.fromEntries(body.activity.questions.map((question) => [question.id, right ? 0 : 1]));
}

/** The quiz, passed with 100%. */
async function passQuiz(agent, lab) {
  const answers = await quizAnswers(agent, lab);
  return complete(agent, lab.quizId, { answers }).expect(200);
}

/** The lesson, the video and the quiz: the assignment is current. */
async function reachAssignment(agent, user, lab) {
  await finishLesson(agent, user, lab);
  await finishVideo(agent, user, lab);
  await passQuiz(agent, lab);
  await open(agent, lab.assignmentId).expect(200);
}

module.exports = { GOOD_ANSWER, VIDEO_SECONDS, makeLab, rewind, open, complete, beat, finishLesson, finishVideo, quizAnswers, passQuiz, reachAssignment };
