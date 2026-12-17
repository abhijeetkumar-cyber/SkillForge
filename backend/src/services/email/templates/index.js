/**
 * The email templates. Each one is a function: data → { subject, html, text }.
 *
 * Every email has an HTML version (what most mail apps show) and a plain-text
 * version (for simple mail apps, and it helps against spam filters).
 * Every value from data goes through escapeHtml() in the HTML, so a name like
 * "<script>" shows as text and never runs.
 *
 * Phase 2: invitation, accountCreated, passwordReset. Phase 3: accountReactivated.
 * Phase 6: courseAssigned, trainerAssigned (to the trainee), traineeAssigned (to the trainer).
 * Phase 7: submissionReviewed (to the trainee: passed or returned).
 * Phase 8: dueSoon and overdue (the daily reminder job, to the trainee).
 */

const { layout, escapeHtml, button, formatDate, formatDay } = require('./layout');

/** Sent when an admin or manager invites someone, and again on "Resend". */
function invitation({ appOrigin, name, inviterName, roleLabel, departmentName, token, expiresAt }) {
  const link = `${appOrigin}/invite/${token}`;
  const subject = `${inviterName} invited you to SkillForge`;
  const intro = `${inviterName} invited you to join SkillForge as a ${roleLabel}${departmentName ? ` in ${departmentName}` : ''}.`;
  const until = `The link works until ${formatDate(expiresAt)} and only once.`;
  return {
    subject,
    html: layout({
      title: subject,
      body: `
        <p>Hello ${escapeHtml(name)},</p>
        <p>${escapeHtml(intro)}</p>
        <p>Open the link to create your password and activate your account:</p>
        ${button(link, 'Accept the invite')}
        <p style="color:#5b6b63;font-size:13px">${escapeHtml(until)} If you did not expect this email, you can ignore it.</p>
        <p style="color:#5b6b63;font-size:13px;word-break:break-all">${escapeHtml(link)}</p>`,
    }),
    text: `Hello ${name},\n\n${intro}\n\nOpen this link to create your password and activate your account:\n${link}\n\n${until} If you did not expect this email, you can ignore it.\n`,
  };
}

/** Sent after the person accepted the invite and the account exists (after the database commit). */
function accountCreated({ appOrigin, name, email }) {
  const link = `${appOrigin}/login`;
  const subject = 'Your SkillForge account is ready';
  return {
    subject,
    html: layout({
      title: subject,
      body: `
        <p>Hello ${escapeHtml(name)},</p>
        <p>Your SkillForge account is active. Log in with <strong>${escapeHtml(email)}</strong> and the password you created.</p>
        ${button(link, 'Log in')}
        <p style="color:#5b6b63;font-size:13px">If you did not create this account, contact your HR or L&amp;D admin.</p>`,
    }),
    text: `Hello ${name},\n\nYour SkillForge account is active. Log in with ${email} and the password you created:\n${link}\n\nIf you did not create this account, contact your HR or L&D admin.\n`,
  };
}

/** Sent after an admin made the account directly (no invite). The password is never in the email. */
function accountCreatedByAdmin({ appOrigin, name, email, adminName }) {
  const link = `${appOrigin}/login`;
  const subject = 'Your SkillForge account is ready';
  return {
    subject,
    html: layout({
      title: subject,
      body: `
        <p>Hello ${escapeHtml(name)},</p>
        <p>${escapeHtml(adminName)} made a SkillForge account for you. Log in with <strong>${escapeHtml(email)}</strong> and the password your admin gave you.</p>
        ${button(link, 'Log in')}
        <p style="color:#5b6b63;font-size:13px">Change your password after you log in. If you did not expect this account, contact your HR or L&amp;D admin.</p>`,
    }),
    text: `Hello ${name},\n\n${adminName} made a SkillForge account for you. Log in with ${email} and the password your admin gave you:\n${link}\n\nChange your password after you log in. If you did not expect this account, contact your HR or L&D admin.\n`,
  };
}

/** Sent by "Forgot password". The link works once, for `minutes` minutes. */
function passwordReset({ appOrigin, name, token, minutes }) {
  const link = `${appOrigin}/reset-password/${token}`;
  const subject = 'Reset your SkillForge password';
  return {
    subject,
    html: layout({
      title: subject,
      body: `
        <p>Hello ${escapeHtml(name)},</p>
        <p>Someone asked to reset the password of your SkillForge account. Open the link to choose a new password:</p>
        ${button(link, 'Choose a new password')}
        <p style="color:#5b6b63;font-size:13px">The link works once, for ${minutes} minutes. If you did not ask for this, ignore this email: your password does not change.</p>
        <p style="color:#5b6b63;font-size:13px;word-break:break-all">${escapeHtml(link)}</p>`,
    }),
    text: `Hello ${name},\n\nSomeone asked to reset the password of your SkillForge account. Open this link to choose a new password:\n${link}\n\nThe link works once, for ${minutes} minutes. If you did not ask for this, ignore this email: your password does not change.\n`,
  };
}

/** Sent when an admin reactivates a deactivated account (decision D2). The old password works again. */
function accountReactivated({ appOrigin, name, email }) {
  const link = `${appOrigin}/login`;
  const subject = 'Your SkillForge account is active again';
  return {
    subject,
    html: layout({
      title: subject,
      body: `
        <p>Hello ${escapeHtml(name)},</p>
        <p>An admin reactivated your SkillForge account. Log in with <strong>${escapeHtml(email)}</strong> and your password.</p>
        ${button(link, 'Log in')}
        <p style="color:#5b6b63;font-size:13px">If you forgot your password, use "Forgot password?" on the login page. If you did not expect this email, contact your HR or L&amp;D admin.</p>`,
    }),
    text: `Hello ${name},\n\nAn admin reactivated your SkillForge account. Log in with ${email} and your password:\n${link}\n\nIf you forgot your password, use "Forgot password?" on the login page. If you did not expect this email, contact your HR or L&D admin.\n`,
  };
}

/**
 * Sent to a trainee when they get new courses (decision: one email per trainee and request,
 * listing every new course). courses: [{ title, dueDate, instructions }].
 */
function courseAssigned({ appOrigin, name, assignerName, courses }) {
  const link = `${appOrigin}/path`;
  const count = courses.length;
  const subject = count === 1 ? `New course: ${courses[0].title}` : `${count} new courses for you`;
  const intro = `${assignerName} assigned you ${count === 1 ? 'a new course' : `${count} new courses`} on SkillForge.`;
  const lineOf = (course) => `${course.title}${course.dueDate ? ` (due ${formatDay(course.dueDate)})` : ''}`;
  const noteOf = (course) => (course.instructions ? `Note: ${course.instructions}` : '');
  const items = courses
    .map(
      (course) =>
        `<li style="margin:0 0 10px"><strong>${escapeHtml(course.title)}</strong>${course.dueDate ? ` <span style="color:#5b6b63">due ${escapeHtml(formatDay(course.dueDate))}</span>` : ''}${
          course.instructions ? `<br><span style="color:#5b6b63;font-size:13px">${escapeHtml(noteOf(course))}</span>` : ''
        }</li>`,
    )
    .join('');
  return {
    subject,
    html: layout({
      title: subject,
      body: `
        <p>Hello ${escapeHtml(name)},</p>
        <p>${escapeHtml(intro)}</p>
        <ul style="padding-left:20px">${items}</ul>
        ${button(link, 'Open my learning path')}
        <p style="color:#5b6b63;font-size:13px">The courses are in your learning path in the order to take them.</p>`,
    }),
    text: `Hello ${name},\n\n${intro}\n\n${courses.map((course) => `- ${lineOf(course)}${course.instructions ? `\n  ${noteOf(course)}` : ''}`).join('\n')}\n\nOpen your learning path: ${link}\n\nThe courses are in your learning path in the order to take them.\n`,
  };
}

/** Sent to a trainee when a manager or an admin chooses a new trainer for them. */
function trainerAssigned({ appOrigin, name, trainerName, assignerName }) {
  const link = `${appOrigin}/dashboard`;
  const subject = `Your trainer is now ${trainerName}`;
  const intro = `${assignerName} chose ${trainerName} as your trainer on SkillForge. Your trainer can assign you courses and reviews your work.`;
  return {
    subject,
    html: layout({
      title: subject,
      body: `
        <p>Hello ${escapeHtml(name)},</p>
        <p>${escapeHtml(intro)}</p>
        ${button(link, 'Open SkillForge')}`,
    }),
    text: `Hello ${name},\n\n${intro}\n\nOpen SkillForge: ${link}\n`,
  };
}

/** Sent to a trainer when a manager or an admin makes them the trainer of a trainee, with the note for the trainer. */
function traineeAssigned({ appOrigin, name, traineeId, traineeName, assignerName, instruction }) {
  const link = `${appOrigin}/workspace/trainees/${encodeURIComponent(traineeId)}`;
  const subject = `New trainee: ${traineeName}`;
  const intro = `${assignerName} made you the trainer of ${traineeName} on SkillForge.`;
  return {
    subject,
    html: layout({
      title: subject,
      body: `
        <p>Hello ${escapeHtml(name)},</p>
        <p>${escapeHtml(intro)}</p>
        ${instruction ? `<p style="border-left:3px solid #c9a94e;padding-left:12px;color:#33433b">${escapeHtml(instruction)}</p>` : ''}
        ${button(link, `Open ${traineeName}'s profile`)}`,
    }),
    text: `Hello ${name},\n\n${intro}\n${instruction ? `\nNote: ${instruction}\n` : ''}\nOpen ${traineeName}'s profile: ${link}\n`,
  };
}

/**
 * Sent to a trainee when a trainer (or an admin) reviewed handed-in work: passed, or returned
 * for changes. The link opens the activity on the lesson page.
 */
function submissionReviewed({ appOrigin, name, reviewerName, title, courseTitle, courseId, activityId, decision, marks, maxMarks, feedback }) {
  const link = `${appOrigin}/courses/${encodeURIComponent(courseId)}/learn/${encodeURIComponent(activityId)}`;
  const passed = decision === 'passed';
  const subject = passed ? `Passed: ${title}` : `Changes needed: ${title}`;
  const intro = passed
    ? `${reviewerName} passed your work for “${title}” in ${courseTitle}.`
    : `${reviewerName} returned your work for “${title}” in ${courseTitle}. Make the changes and hand it in again.`;
  const marksLine = `Marks: ${marks} of ${maxMarks}`;
  return {
    subject,
    html: layout({
      title: subject,
      body: `
        <p>Hello ${escapeHtml(name)},</p>
        <p>${escapeHtml(intro)}</p>
        <p><strong>${escapeHtml(marksLine)}</strong></p>
        ${feedback ? `<p style="border-left:3px solid #c9a94e;padding-left:12px;color:#33433b">${escapeHtml(feedback)}</p>` : ''}
        ${button(link, passed ? 'Open the course' : 'Open the task')}`,
    }),
    text: `Hello ${name},\n\n${intro}\n\n${marksLine}\n${feedback ? `\nFeedback: ${feedback}\n` : ''}\n${passed ? 'Open the course' : 'Open the task'}: ${link}\n`,
  };
}


/** The daily job: an open course is due within DUE_SOON_DAYS days (sent once per due date). */
function dueSoon({ appOrigin, name, courseTitle, courseId, dueDate, daysLeft }) {
  const link = `${appOrigin}/courses/${courseId}`;
  const when = daysLeft === 0 ? 'today' : daysLeft === 1 ? 'tomorrow' : `in ${daysLeft} days`;
  const subject = `Due ${when}: ${courseTitle}`;
  const intro = `Your course "${courseTitle}" is due ${when} (${formatDay(dueDate)}).`;
  return {
    subject,
    html: layout({
      title: subject,
      body: `
        <p>Hello ${escapeHtml(name)},</p>
        <p>${escapeHtml(intro)}</p>
        ${button(link, 'Continue the course')}
        <p style="color:#5b6b63;font-size:13px">If you need more time, talk to your trainer or manager.</p>`,
    }),
    text: `Hello ${name},\n\n${intro}\n\nContinue the course: ${link}\n\nIf you need more time, talk to your trainer or manager.\n`,
  };
}

/** The daily job: an open course passed its due date (sent once per due date). */
function overdue({ appOrigin, name, courseTitle, courseId, dueDate }) {
  const link = `${appOrigin}/courses/${courseId}`;
  const subject = `Overdue: ${courseTitle}`;
  const intro = `Your course "${courseTitle}" was due on ${formatDay(dueDate)} and is not complete yet.`;
  return {
    subject,
    html: layout({
      title: subject,
      body: `
        <p>Hello ${escapeHtml(name)},</p>
        <p>${escapeHtml(intro)}</p>
        ${button(link, 'Open the course')}
        <p style="color:#5b6b63;font-size:13px">Your trainer and your manager can see overdue courses. Talk to them if you need help.</p>`,
    }),
    text: `Hello ${name},\n\n${intro}\n\nOpen the course: ${link}\n\nYour trainer and your manager can see overdue courses. Talk to them if you need help.\n`,
  };
}

module.exports = { invitation, accountCreated, accountCreatedByAdmin, passwordReset, accountReactivated, courseAssigned, trainerAssigned, traineeAssigned, submissionReviewed, dueSoon, overdue };
