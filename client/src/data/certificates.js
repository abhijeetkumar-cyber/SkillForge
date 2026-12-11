// date-fns helper: adds a number of months to a date.
import { addMonths } from 'date-fns';
// The mock "courses" table, to read how long each certificate is valid.
import { courses } from '@/data/courses';
// The mock "enrollments" table. Each completed enrollment gets a certificate.
import { enrollments } from '@/data/enrollments';
// The localStorage "database": certificates of newly completed courses stay after a refresh.
import { loadTable, saveTable } from '@/lib/mockDb';

/**
 * Mock "certificates" table: one row for each completed course.
 * The first time the app runs, the rows are made from the completed
 * enrollments, as a Phase 2 seed script would do. After that, the
 * activity progress store adds a row when a learner finishes the last
 * activity of a course (Phase 2: the API, in the same transaction).
 */

/** The certificate row for one completed enrollment. */
export function buildCertificate(enrollment) {
  // Find the course of this enrollment.
  const course = courses.find((candidate) => candidate.id === enrollment.courseId);
  // How many months the certificate is valid, or null when it never expires.
  const validMonths = course?.certificateValidMonths ?? null;

  // The certificate row.
  return {
    // Reuse the enrollment id: "enr_007" becomes "cer_007".
    id: enrollment.id.replace('enr_', 'cer_'),
    // A link back to the enrollment that earned it.
    enrollmentId: enrollment.id,
    userId: enrollment.userId,
    courseId: enrollment.courseId,
    // The certificate is issued on the day the course was completed.
    issuedAt: enrollment.completedAt,
    // The completion date plus the valid months, as an ISO string.
    // No valid months (null): the certificate never expires, so expiresAt is null.
    expiresAt: validMonths ? addMonths(new Date(enrollment.completedAt), validMonths).toISOString() : null,
  };
}

// The seed rows: one certificate for each enrollment that has a completion date.
// A function, so the rows are only built when no saved table exists.
function seedCertificates() {
  return enrollments.filter((enrollment) => enrollment.completedAt).map(buildCertificate);
}

// The name of the table in localStorage ("v2" changes when the seed rows change).
const CERTIFICATES_TABLE = 'certificates.v2';

// "export" lets the services import the array: the saved table, or the seed rows the first time.
// "?? seedCertificates()" builds the seed only when loadTable found nothing (null).
export const certificates = loadTable(CERTIFICATES_TABLE, null) ?? seedCertificates();

/** Save the table after a change (a new certificate, or a demo reset that removed one). */
export function saveCertificates() {
  saveTable(CERTIFICATES_TABLE, certificates);
}
