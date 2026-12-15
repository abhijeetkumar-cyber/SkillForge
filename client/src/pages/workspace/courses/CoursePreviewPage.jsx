// useState keeps the file in the preview.
import { useState } from 'react';
// Link goes back to the editor; useParams and useSearchParams read the address.
import { Link, useParams, useSearchParams } from 'react-router';
// useQuery loads the course and the video URL.
import { useQuery } from '@tanstack/react-query';
// The icons.
import { ExternalLink, Eye, FileText, Pencil } from 'lucide-react';
// The plain kit.
import { ErrorMessage, LoadingState, PageHeader, Panel, StaffButton, Tag, staffButtonClasses } from '@/components/staff';
// The file preview.
import FilePreviewDialog from '@/components/trainer/FilePreviewDialog';
// The activity icons.
import { ACTIVITY_ICONS } from '@/components/learning/learningIcons';
// The kinds and their words.
import { FILE_MATERIAL_KINDS, MATERIAL_KIND_LABELS, MATERIAL_KINDS, QUESTION_KINDS, SUBMISSION_FORMAT_LABELS } from '@/constants/courses';
import { ACTIVITY_TYPE_LABELS, ACTIVITY_TYPES } from '@/constants/learning';
// The query keys.
import { queryKeys, SIGNED_LINK_QUERY } from '@/lib/queryClient';
// cn joins class names.
import { cn } from '@/lib/cn';
// The services.
import { getCourseForEdit } from '@/services/courseBuilderService';
import { getFileUrl } from '@/services/fileStorageService';

/** A stored video in a player. */
function StoredVideo({ file }) {
  const url = useQuery({ queryKey: queryKeys.fileUrl(file.id), queryFn: () => getFileUrl(file.id), ...SIGNED_LINK_QUERY });
  if (url.isPending) return <LoadingState label="Loading the video…" />;
  if (url.isError) return <ErrorMessage error={url.error} title="The video could not be loaded." />;
  return <video src={url.data.url} controls className="max-h-96 w-full rounded-md bg-black" />;
}

/** One activity as the trainee sees it. Answer keys, marking guidance and checklists are not shown. */
function ActivityPreview({ activity, number, onOpenFile }) {
  const Icon = ACTIVITY_ICONS[activity.type];
  return (
    <details className="group rounded-md border border-zinc-200 bg-white">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 focus-visible:outline-2 focus-visible:outline-emerald-700">
        <span className="w-6 text-xs text-zinc-500 tabular-nums">{number}</span>
        <Icon className="size-4 shrink-0 text-zinc-500" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block font-medium text-zinc-900">{activity.title}</span>
          {activity.description && <span className="block text-sm text-zinc-600">{activity.description}</span>}
        </span>
        <span className="text-xs text-zinc-500">{ACTIVITY_TYPE_LABELS[activity.type]} · {activity.minutes} min</span>
      </summary>
      <div className="space-y-4 border-t border-zinc-200 px-4 py-4 text-sm text-zinc-800">
        {activity.instructions && <p className="rounded-md bg-zinc-50 px-3 py-2 text-zinc-700">{activity.instructions}</p>}
        {activity.type === ACTIVITY_TYPES.LESSON && activity.content.map((paragraph, index) => <p key={index} className="leading-relaxed">{paragraph}</p>)}
        {activity.type === ACTIVITY_TYPES.VIDEO && (
          <>
            {activity.videoFile ? <StoredVideo file={activity.videoFile} /> : activity.videoUrl ? <p className="text-zinc-600">Video link: <a href={activity.videoUrl} target="_blank" rel="noreferrer" className="break-all text-emerald-800 underline">{activity.videoUrl}</a></p> : <p className="text-zinc-600">A built-in slide video ({activity.durationSeconds} seconds).</p>}
            {activity.keyPoints.length > 0 && <ul className="list-disc space-y-1 pl-5">{activity.keyPoints.map((point) => <li key={point}>{point}</li>)}</ul>}
          </>
        )}
        {activity.type === ACTIVITY_TYPES.QUIZ && (
          <ol className="space-y-3">
            <p className="text-zinc-600">{activity.questions.length} questions. Pass mark {activity.passPercent}%.</p>
            {activity.questions.map((question, index) => (
              <li key={question.id || index} className="rounded-md border border-zinc-200 p-3">
                <p className="font-medium">{index + 1}. {question.text}</p>
                {question.kind === QUESTION_KINDS.SHORT_ANSWER ? (
                  <p className="mt-2 rounded border border-dashed border-zinc-300 px-3 py-4 text-zinc-500">The trainee writes a short answer here.</p>
                ) : (
                  <ul className="mt-2 space-y-1">
                    {(question.kind === QUESTION_KINDS.TRUE_FALSE ? ['True', 'False'] : question.options).map((option) => (
                      <li key={option} className="flex items-center gap-2 text-zinc-700"><span className="size-3.5 rounded-full border border-zinc-400" aria-hidden="true" />{option}</li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ol>
        )}
        {(activity.type === ACTIVITY_TYPES.ASSIGNMENT || activity.type === ACTIVITY_TYPES.PRACTICAL) && (
          <>
            <p className="whitespace-pre-line">{activity.prompt}</p>
            <p className="text-zinc-600">
              {activity.marks} marks · pass {activity.passPercent}% · hand in: {(activity.formats ?? []).map((format) => SUBMISSION_FORMAT_LABELS[format]).join(', ')}
              {activity.dueInDays ? ` · due ${activity.dueInDays} days after the course is assigned` : ''}
            </p>
          </>
        )}
        {activity.materials.length > 0 && (
          <div>
            <p className="font-medium">Materials</p>
            <ul className="mt-2 space-y-2">
              {activity.materials.map((material) => (
                <li key={material.id} className="flex flex-wrap items-center gap-2">
                  <FileText className="size-4 text-zinc-500" aria-hidden="true" />
                  <span className="font-medium">{material.title}</span>
                  <Tag>{MATERIAL_KIND_LABELS[material.kind]}</Tag>
                  {FILE_MATERIAL_KINDS.includes(material.kind) && material.file && (
                    <StaffButton variant="ghost" size="sm" leftIcon={Eye} onClick={() => onOpenFile(material)}>Open</StaffButton>
                  )}
                  {(material.kind === MATERIAL_KINDS.LINK || material.kind === MATERIAL_KINDS.VIDEO_LINK) && (
                    <a href={material.url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-emerald-800 underline">
                      Open link <ExternalLink className="size-3.5" aria-hidden="true" />
                    </a>
                  )}
                  {material.kind === MATERIAL_KINDS.NOTE && <p className="w-full rounded-md bg-amber-50 px-3 py-2 whitespace-pre-line text-zinc-800">{material.text}</p>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </details>
  );
}

/**
 * Preview (/workspace/courses/:courseId/preview?version=draft|live): the course as trainees see it, read-only.
 * "Draft" shows the unpublished changes; "Published" shows what trainees have now.
 */
export default function CoursePreviewPage() {
  const { courseId } = useParams();
  const [params, setParams] = useSearchParams();
  const version = params.get('version') === 'live' ? 'live' : 'draft';
  const [openFile, setOpenFile] = useState(null);
  const query = useQuery({ queryKey: queryKeys.managedCourse(courseId, version), queryFn: () => getCourseForEdit(courseId, { version }) });

  if (query.isPending) return <LoadingState label="Loading the preview…" />;
  if (query.isError) return <ErrorMessage error={query.error} onRetry={() => query.refetch()} title="The preview could not be loaded." />;
  const { course, modules, draft } = query.data;
  let number = 0;

  return (
    <div className="space-y-6">
      <title>{`Preview ${course.title} | SkillForge`}</title>
      <PageHeader
        title={`Preview: ${course.title}`}
        description="What trainees see. Answers and marking notes are hidden."
        back={{ to: `/workspace/courses/${courseId}/edit`, label: 'Back to the editor' }}
        actions={
          <>
            {/* The version switch: two buttons, the pressed one is the open version. */}
            <div role="group" aria-label="Version" className="inline-flex rounded-md border border-zinc-300 bg-white p-0.5">
              {[['draft', draft.exists ? 'With unpublished changes' : 'Latest'], ['live', 'Published']].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={version === value}
                  onClick={() => setParams(value === 'draft' ? {} : { version: value }, { replace: true })}
                  className={cn('rounded px-3 py-1.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-emerald-700', version === value ? 'bg-emerald-700 text-white' : 'text-zinc-700 hover:bg-zinc-100')}
                >
                  {label}
                </button>
              ))}
            </div>
            <Link to={`/workspace/courses/${courseId}/edit`} className={staffButtonClasses({ variant: 'secondary' })}><Pencil className="size-4" aria-hidden="true" />Edit</Link>
          </>
        }
      />

      <Panel>
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Tag>{course.categoryLabel}</Tag>
            <Tag>{course.levelLabel}</Tag>
            <Tag>{course.durationMinutes} minutes</Tag>
            {course.tags?.map((tag) => <Tag key={tag} tone="blue">{tag}</Tag>)}
          </div>
          <h2 className="text-xl font-semibold">{course.title}</h2>
          <p className="text-sm whitespace-pre-line text-zinc-700">{course.description}</p>
          {course.objectives?.length > 0 && (
            <div>
              <p className="text-sm font-medium">You will be able to:</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-zinc-700">{course.objectives.map((objective) => <li key={objective}>{objective}</li>)}</ul>
            </div>
          )}
          {course.prerequisites && <p className="text-sm text-zinc-700"><span className="font-medium">Before you start:</span> {course.prerequisites}</p>}
        </div>
      </Panel>

      {modules.length === 0 && <Panel><p className="text-sm text-zinc-700">This version has no modules yet.</p></Panel>}
      {modules.map((module, index) => (
        <section key={module.id} aria-labelledby={`preview-${module.id}`} className="space-y-2">
          <h2 id={`preview-${module.id}`} className="text-lg font-semibold">{module.isFinal ? module.title : `Module ${index + 1}: ${module.title}`}</h2>
          {module.description && <p className="text-sm text-zinc-600">{module.description}</p>}
          <div className="space-y-2">
            {module.activities.map((activity) => {
              number += 1;
              return <ActivityPreview key={activity.id} activity={activity} number={number} onOpenFile={setOpenFile} />;
            })}
          </div>
        </section>
      ))}

      {openFile && <FilePreviewDialog file={openFile.file} open downloadable={openFile.downloadable} onClose={() => setOpenFile(null)} />}
    </div>
  );
}
