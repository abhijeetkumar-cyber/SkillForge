// date-fns helper: adds a number of months to a date.
import { addMonths } from 'date-fns';
// The mock "courses" table, to read how long each certificate is valid.
import { courses } from '@/data/courses';
// The mock "enrollments" table. Each completed enrollment gets a certificate.
import { enrollments } from '@/data/enrollments';

/**
 * Mock "certificates" table: one row for each completed course.
 * The API creates the row when the last lesson and the quiz are done
 * (Step 9). Here the rows are made from the completed enrollments, as a
 * Phase 2 seed script would do.
 */
// Build the table from the enrollments in two steps.
export const certificates = enrollments
  // Step 1: keep only the enrollments that have a completion date.
  .filter((enrollment) => enrollment.completedAt)
  // Step 2: turn each one into a certificate row.
  .map((enrollment) => {
    // Find the course of this enrollment.
    const course = courses.find((candidate) => candidate.id === enrollment.courseId);
    // How many months the certificate is valid, or null when it never expires.
    const validMonths = course.certificateValidMonths;

    // The certificate row.
    return {
      // Reuse the enrollment number: "enr_007" becomes "cer_007".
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
  });
