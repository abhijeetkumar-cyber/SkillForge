// useNavigate opens the editor after the course is made.
import { useNavigate } from 'react-router';
// useMutation creates the course; useQueryClient refreshes the lists.
import { useMutation, useQueryClient } from '@tanstack/react-query';
// The plain kit.
import { PageHeader, Panel, staffToast } from '@/components/staff';
// The details form and its empty values.
import CourseDetailsForm from '@/components/courseEditor/CourseDetailsForm';
import { EMPTY_COURSE_VALUES } from '@/components/courseEditor/courseFormValues';
// The query keys.
import { queryKeys } from '@/lib/queryClient';
// The builder service.
import { createCourse } from '@/services/courseBuilderService';

/** Create course (/workspace/courses/new): the details first; the editor opens after, to add modules. */
export default function CourseNewPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const create = useMutation({
    mutationFn: createCourse,
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.managedCourseLists });
      queryClient.invalidateQueries({ queryKey: queryKeys.trainerOverview });
      queryClient.setQueryData(queryKeys.managedCourse(result.course.id, 'draft'), result);
      staffToast.success('Course created as a draft. Add the first module.');
      navigate(`/workspace/courses/${result.course.id}/edit?section=new-module`, { replace: true });
    },
  });
  return (
    <div className="space-y-6">
      <title>Create course | SkillForge</title>
      <PageHeader title="Create course" description="Start with the details. You add modules, lessons and assessments next. Nothing is visible to trainees until you publish." back={{ to: '/workspace/courses', label: 'Courses' }} />
      <Panel className="max-w-4xl">
        <CourseDetailsForm defaultValues={EMPTY_COURSE_VALUES} submitLabel="Create course" onSubmit={async (values) => {
          // The page moves to the editor, so the form needs no saved values back.
          await create.mutateAsync(values);
        }} onCancel={() => navigate('/workspace/courses')} />
      </Panel>
    </div>
  );
}
