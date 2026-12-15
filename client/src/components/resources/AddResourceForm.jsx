// useState keeps data between renders.
import { useState } from 'react';
// useForm is the main hook of react-hook-form. It tracks the values and errors of a form.
import { useForm } from 'react-hook-form';
// zodResolver lets react-hook-form check the values with a zod schema.
import { zodResolver } from '@hookform/resolvers/zod';
// TanStack Query hooks:
// useQuery reads data, useMutation changes data, useQueryClient gives access to the cache.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
// toast shows a small pop-up message in a corner of the screen.
import toast from 'react-hot-toast';
// Icons from the lucide-react icon set: a link, a plus sign and a video camera.
import { Link2, Plus, Video } from 'lucide-react';
// Shared UI building blocks of this project.
import { Alert, Button, Checkbox, Input, RadioCard, Select, Spinner, Textarea } from '@/components/ui';
// The resource types a link can have, the list of topics, and the readable name of each type.
import { LINK_RESOURCE_TYPES, RESOURCE_TOPICS, RESOURCE_TYPE_LABELS } from '@/constants/resources';
// Our hook that reads the login session from the auth context.
import { useAuth } from '@/hooks/useAuth';
// The cache keys of TanStack Query, kept in one place so every file uses the same ones.
import { queryKeys } from '@/lib/queryClient';
// The zod schema with the rules for a new link.
import { resourceLinkSchema } from '@/schemas/resourceSchemas';
// The error class the services throw when the API answers with an error.
import { ApiError } from '@/services/apiError';
// The service function that loads the list of departments.
import { listDepartments } from '@/services/departmentService';
// The service function that says if file storage (Backblaze B2, through the API) is connected: { connected, provider }.
import { getStorageStatus } from '@/services/fileStorageService';
// The service function that saves a new link resource.
import { addResourceLink } from '@/services/resourceService';

// The message to show when the error did not come from the API (for example, no network).
const UNKNOWN_ERROR = 'Something went wrong. Check your connection and try again.';

// The options of the "Type" select, in the { value, label } shape that <Select> expects.
const TYPE_OPTIONS = LINK_RESOURCE_TYPES.map((type) => ({ value: type, label: RESOURCE_TYPE_LABELS[type] }));
// The options of the "Topic" select, built from the topic list.
const TOPIC_OPTIONS = RESOURCE_TOPICS.map(({ id, label }) => ({ value: id, label }));

// The two things a person can add: a link or an uploaded video.
const KINDS = { LINK: 'link', VIDEO: 'video' };

/** The form inside the "Add document" dialog. */
// onCancel: called when the person clicks Cancel. onAdded: called with the new resource after saving.
export default function AddResourceForm({ onCancel, onAdded }) {
  // The logged-in user. We use the department to fill a default value.
  const { user } = useAuth();
  // The TanStack Query cache, so we can update the cached resource list.
  const queryClient = useQueryClient();
  // Which choice is selected: link or video. It starts with link.
  const [kind, setKind] = useState(KINDS.LINK);

  // Ask if file storage is connected. useQuery runs queryFn, caches the answer under
  // queryKey, and gives back { data, isPending, isError }.
  const storageQuery = useQuery({ queryKey: queryKeys.storageStatus, queryFn: getStorageStatus });
  // Load the departments for the "Who is it for?" checkboxes.
  const departmentsQuery = useQuery({ queryKey: queryKeys.departments, queryFn: listDepartments });
  // true only when the answer has arrived and says "connected" (the API uses Backblaze B2).
  // In development the API keeps files in its memory and answers connected: false. "?." is safe while data is still undefined.
  const isStorageConnected = storageQuery.data?.connected === true;

  // Set up the form.
  // register: connects an input to the form.
  // handleSubmit: wraps our submit function. It validates first and only calls it when all values are valid.
  // setError: puts an error on a field (or on the whole form) by hand.
  // errors: the current error of each field. isSubmitting: true while onSubmit is still running.
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    // Use the zod schema to validate the values.
    resolver: zodResolver(resourceLinkSchema),
    // Validate a field the first time it loses focus, then on every change.
    mode: 'onTouched',
    // The starting value of each field.
    defaultValues: {
      title: '',
      url: '',
      resourceType: '',
      topicId: '',
      // Most people share something useful for their own department.
      // So the checkbox of the user's department starts ticked.
      departmentIds: [user.departmentId],
      description: '',
    },
  });

  // useMutation wraps a function that changes data on the server.
  // It tracks the state of the request (isPending, isError) for us.
  const addition = useMutation({ mutationFn: addResourceLink });

  // Runs only after all values passed the zod checks.
  async function onSubmit(values) {
    // try/catch: if the request fails, the code jumps to "catch".
    try {
      // mutateAsync runs the mutation and returns a promise, so we can "await" the new resource.
      // (mutate, without Async, does not return a promise.)
      const resource = await addition.mutateAsync(values);
      // Show the new card at once: put it at the top of the cached list...
      // setQueryData changes the cached data directly, with no request.
      // If the list is not in the cache yet, leave it as it is.
      queryClient.setQueryData(queryKeys.resources, (list) =>
        list ? { items: [resource, ...list.items], total: list.total + 1 } : list,
      );
      // ...then fetch the list again in the background to be sure it matches the server.
      // invalidateQueries marks the cached list as old, so TanStack Query loads it again.
      queryClient.invalidateQueries({ queryKey: queryKeys.resources });
      // Tell the person that it worked.
      toast.success(`"${resource.title}" was added.`);
      // Let the parent know, so it can close the dialog.
      onAdded(resource);
    } catch (error) {
      // The API said which field is wrong: show the message under that field and focus it.
      if (error instanceof ApiError && error.field) {
        setError(error.field, { message: error.message }, { shouldFocus: true });
        // Stop here, so the general error below is not set too.
        return;
      }
      // Any other error: show it at the top of the form.
      setError('root.server', { message: error instanceof ApiError ? error.message : UNKNOWN_ERROR });
    }
  }

  // A grid with the "kind" choice on top and the form (or a note) under it.
  return (
    <div className="grid gap-6">
      {/* A fieldset groups related controls. The legend is the question for the group. */}
      <fieldset>
        <legend className="text-sm font-medium text-slate-900">What do you want to add?</legend>
        {/* Two radio cards side by side from the "sm" screen size. */}
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          {/* The "link" choice. Both cards share name="kind", so only one can be selected. */}
          {/* checked comes from state, and onChange updates the state. This is a "controlled" input. */}
          <RadioCard
            name="kind"
            value={KINDS.LINK}
            checked={kind === KINDS.LINK}
            onChange={() => setKind(KINDS.LINK)}
            icon={Link2}
            label="A link"
            description="A course, video or document on another website."
          />
          {/* The "video" choice. It is disabled until file storage is connected. */}
          {/* The description changes with the state of the storage check (a nested ternary). */}
          <RadioCard
            name="kind"
            value={KINDS.VIDEO}
            checked={kind === KINDS.VIDEO}
            onChange={() => setKind(KINDS.VIDEO)}
            disabled={!isStorageConnected}
            icon={Video}
            label="Upload a video"
            description={
              storageQuery.isPending
                ? 'Checking file storage…'
                : isStorageConnected
                  ? 'An MP4 or WebM file, kept in private storage.'
                  : 'Turns on when SkillForge is connected to Backblaze B2 file storage.'
            }
          />
        </div>
      </fieldset>

      {/* Video selected: show a note. Link selected: show the link form. */}
      {kind === KINDS.VIDEO ? (
        // The library API takes links only, so we only explain that.
        <Alert variant="info" title="Video upload is not built yet">
          File storage (Backblaze B2) is connected, but the library takes links only for now. Add the video as a link to the page where it plays.
        </Alert>
      ) : (
        // noValidate turns off the browser's own validation, because zod does it.
        // onSubmit: handleSubmit validates first, then calls our onSubmit.
        <form noValidate onSubmit={handleSubmit(onSubmit)} className="grid gap-5">
          {/* Show the form-wide error only when there is one. */}
          {errors.root?.server && <Alert variant="error">{errors.root.server.message}</Alert>}

          {/* The title field. {...register('title')} connects it to the form. */}
          <Input label="Title" required error={errors.title?.message} {...register('title')} />

          {/* The link field. type "url" and inputMode "url" show a URL keyboard on phones. */}
          {/* hint: a help text under the field. */}
          <Input
            label="Link"
            type="url"
            inputMode="url"
            placeholder="https://"
            hint="Paste the full address, for example https://developer.mozilla.org/…"
            required
            error={errors.url?.message}
            {...register('url')}
          />

          {/* The two selects side by side from the "sm" screen size. */}
          <div className="grid gap-5 sm:grid-cols-2">
            {/* The resource type. placeholder is the first, empty option. */}
            <Select
              label="Type"
              placeholder="Choose a type"
              options={TYPE_OPTIONS}
              required
              error={errors.resourceType?.message}
              {...register('resourceType')}
            />
            {/* The topic. */}
            <Select
              label="Topic"
              placeholder="Choose a topic"
              options={TOPIC_OPTIONS}
              required
              error={errors.topicId?.message}
              {...register('topicId')}
            />
          </div>

          {/* The audience: one checkbox per department. */}
          {/* aria-describedby links the group to the hint text, so screen readers read it. */}
          <fieldset aria-describedby="audience-hint">
            <legend className="text-sm font-medium text-slate-900">Who is it for?</legend>
            {/* The hint. Its id matches aria-describedby above. */}
            <p id="audience-hint" className="mt-1 text-xs text-slate-500">
              Leave every box empty to share it with everyone in the company.
            </p>
            {/* While the departments load, show a small spinner. */}
            {departmentsQuery.isPending && <Spinner size="sm" label="Loading departments" className="mt-3" />}
            {/* If loading failed, show an error. The form still works without departments. */}
            {departmentsQuery.isError && (
              <Alert variant="error" className="mt-3">
                The departments could not be loaded. You can still share the link with everyone.
              </Alert>
            )}
            {/* When the departments are here, show one checkbox for each. */}
            {departmentsQuery.data && (
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {/* All checkboxes register under the same name "departmentIds". */}
                {/* react-hook-form then collects the values of the ticked boxes into one array. */}
                {departmentsQuery.data.map((department) => (
                  <Checkbox
                    key={department.id}
                    label={department.name}
                    value={department.id}
                    {...register('departmentIds')}
                  />
                ))}
              </div>
            )}
          </fieldset>

          {/* The optional description. rows sets the height in lines. */}
          <Textarea
            label="Description"
            rows={3}
            hint="Optional. What will people learn? Up to 300 characters."
            error={errors.description?.message}
            {...register('description')}
          />

          {/* The buttons. On phones they stack, with the main button on top (flex-col-reverse). */}
          {/* A thin line above them separates the buttons from the fields. */}
          <div className="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:justify-end">
            {/* Cancel closes the dialog. It is disabled while the form is saving. */}
            <Button variant="outline" onClick={onCancel} disabled={isSubmitting}>
              Cancel
            </Button>
            {/* The submit button. It shows a spinner and "Adding" while saving. */}
            <Button type="submit" leftIcon={Plus} isLoading={isSubmitting} loadingText="Adding">
              Add document
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
