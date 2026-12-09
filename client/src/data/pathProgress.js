/**
 * Mock "path progress" table: which track each person follows and which of its
 * courses they finished. Courses are always finished in order, so completedCourseIds
 * is always the first part of the track's course list.
 *
 * The fields (the same in every row):
 * userId:             the person (a row in src/data/users.js).
 * trackId:            the track they follow (a row in src/data/careerTracks.js).
 * completedCourseIds: the finished courses, in the order they were finished.
 * startedAt:          when they started the track, as an ISO 8601 date string.
 *
 * The admin and the trainer have no row, so they see "Choose your path" first.
 * The service pushes new rows when someone starts a path.
 */
export const pathProgress = [
  // Rahul, Software Engineer: onboarding done and the first four foundation courses.
  {
    userId: 'usr_employee_01',
    trackId: 'trk_full_stack',
    completedCourseIds: [
      'onb_orientation',
      'onb_code_of_conduct',
      'onb_posh',
      'onb_infosec',
      'onb_data_privacy',
      'fs_html',
      'fs_css',
      'fs_js',
      'sk_git',
    ],
    startedAt: '2026-11-03T04:30:00.000Z',
  },
  // The Frontend Developer: well into the core level.
  {
    userId: 'usr_employee_02',
    trackId: 'trk_frontend',
    completedCourseIds: [
      'onb_orientation',
      'onb_code_of_conduct',
      'onb_posh',
      'onb_infosec',
      'onb_data_privacy',
      'fs_html',
      'fs_css',
      'fs_js',
      'sk_git',
      'fs_js_adv',
      'fs_tailwind',
      'fs_react',
    ],
    startedAt: '2026-10-06T04:30:00.000Z',
  },
  // The QA Engineer: still in onboarding.
  {
    userId: 'usr_employee_03',
    trackId: 'trk_qa',
    completedCourseIds: ['onb_orientation', 'onb_code_of_conduct', 'onb_posh'],
    startedAt: '2026-12-01T04:30:00.000Z',
  },
  // The Account Executive: onboarding done and the sales foundations started.
  {
    userId: 'usr_employee_04',
    trackId: 'trk_sales',
    completedCourseIds: [
      'onb_orientation',
      'onb_code_of_conduct',
      'onb_posh',
      'onb_infosec',
      'onb_data_privacy',
      'sl_offerings',
    ],
    startedAt: '2026-11-17T04:30:00.000Z',
  },
  // The Financial Analyst: just started.
  {
    userId: 'usr_employee_05',
    trackId: 'trk_finance',
    completedCourseIds: ['onb_orientation'],
    startedAt: '2026-12-07T04:30:00.000Z',
  },
  // The manager follows the project manager track, half way through.
  {
    userId: 'usr_manager_01',
    trackId: 'trk_project_manager',
    completedCourseIds: [
      'onb_orientation',
      'onb_code_of_conduct',
      'onb_posh',
      'onb_infosec',
      'onb_data_privacy',
      'pm_fundamentals',
      'sk_communication',
      'sk_excel',
    ],
    startedAt: '2026-09-01T04:30:00.000Z',
  },
];
