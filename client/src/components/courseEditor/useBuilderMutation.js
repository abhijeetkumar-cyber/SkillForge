// useMutation runs a change; useQueryClient updates the cache.
import { useMutation, useQueryClient } from '@tanstack/react-query';
// The plain toasts.
import { staffToast } from '@/components/staff';
// The query keys.
import { queryKeys } from '@/lib/queryClient';

/**
 * Run a course builder change and keep every page in step.
 * The service answers with the builder course (draft version), so the cache gets it at once;
 * the lists, the live version and the overview refresh in the background.
 *   const save = useBuilderMutation(courseId, (values) => updateCourse(courseId, values), { success: 'Saved as draft.' });
 * success: a toast text, or a function of the result. onSuccess / onError: extra work of the caller.
 * Errors with a field go to the caller's onError (the form shows them); others show a toast too.
 */
export default function useBuilderMutation(courseId, mutationFn, { success, onSuccess, onError, toastErrors = true } = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (result, variables) => {
      // The draft view the service sent back.
      if (result?.course) queryClient.setQueryData(queryKeys.managedCourse(courseId, 'draft'), result);
      // The rest refresh in the background.
      queryClient.invalidateQueries({ queryKey: queryKeys.managedCourseLists });
      queryClient.invalidateQueries({ queryKey: queryKeys.managedCourse(courseId, 'live') });
      queryClient.invalidateQueries({ queryKey: queryKeys.courseAssignments(courseId) });
      const text = typeof success === 'function' ? success(result, variables) : success;
      if (text) staffToast.success(text);
      onSuccess?.(result, variables);
    },
    onError: (error, variables) => {
      // Someone else saved the draft at the same moment (409 DRAFT_CHANGED): load the newest draft, so the next try works.
      if (error?.code === 'DRAFT_CHANGED') queryClient.invalidateQueries({ queryKey: queryKeys.managedCourse(courseId, 'draft') });
      if (toastErrors && !error.field) staffToast.error(error.message ?? 'Something went wrong. Try again.');
      onError?.(error, variables);
    },
  });
}
