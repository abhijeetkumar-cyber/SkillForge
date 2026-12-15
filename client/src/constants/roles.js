/**
 * The four roles of SkillForge. The same strings are stored in the database
 * (the backend's ROLES in models/enums.js) and sent by the API, so compare against these
 * constants instead of typing 'employee' by hand.
 */
// Object.freeze() makes the object read-only, so no code can change a role by mistake.
// Use it like this: user.role === ROLES.ADMIN. A typo such as ROLES.ADMN gives
// undefined, which is easier to spot than a wrong string.
export const ROLES = Object.freeze({
  // Takes training. The interface calls this role "Trainee" (see ROLE_LABELS);
  // the stored value stays 'employee', so saved data and tokens keep working.
  EMPLOYEE: 'employee',
  // Takes training and sees the training of their own team.
  MANAGER: 'manager',
  // Makes and teaches courses.
  TRAINER: 'trainer',
  // HR or L&D admin: invites people and sees everything.
  ADMIN: 'admin',
});

/** Text to show for each role in the interface. */
// The keys in square brackets are computed: [ROLES.EMPLOYEE] becomes the key 'employee'.
// So ROLE_LABELS[user.role] gives the text to show, like 'Trainee'.
export const ROLE_LABELS = Object.freeze({
  // The value is 'employee', but people see "Trainee": the person who does assigned courses.
  [ROLES.EMPLOYEE]: 'Trainee',
  [ROLES.MANAGER]: 'Manager',
  [ROLES.TRAINER]: 'Trainer',
  [ROLES.ADMIN]: 'Admin',
});
