// useMemo remembers a computed value until its inputs change.
// useState keeps a value that, when changed, makes React render the component again.
import { useMemo, useState } from 'react';
// Link changes the URL without a full page reload.
import { Link } from 'react-router';
// useQuery loads server data and keeps it in the TanStack Query cache.
import { useQuery } from '@tanstack/react-query';
// Icons from lucide-react: a book mark, a library (books) icon, a plus sign, and a "no search results" icon.
import { BookMarked, Plus } from 'lucide-react';
// The form that adds a new learning resource (shown in a modal).
import AddResourceForm from '@/components/resources/AddResourceForm';
// The trainee's personal resources: PDFs, videos and links from the trainer and manager.
import PersonalResources from '@/components/resources/PersonalResources';
// The modal that asks "Remove this resource?" and removes it.
import RemoveResourceModal from '@/components/resources/RemoveResourceModal';
// ResourceCard shows one resource (title, type, topic, link).
import ResourceCard from '@/components/resources/ResourceCard';
// ResourceFilters shows the search box and the topic and type select boxes.
import ResourceFilters from '@/components/resources/ResourceFilters';
// UI kit parts: alert box, button, empty state, modal dialog, spinner, and the button class helper.
import { Alert, Button, EmptyState, Modal, Spinner, buttonClasses } from '@/components/ui';
// The page title over the forest.
import GroveHeader from '@/components/grove/GroveHeader';
// ROLES holds the role names, so we never type them as strings.
import { ROLES } from '@/constants/roles';
// useAuth gives the logged-in user.
import { useAuth } from '@/hooks/useAuth';
// useWorldStation glides the 3D forest camera to this page's place on the path.
import useWorldStation from '@/hooks/useWorldStation';
// queryKeys holds the cache keys used by useQuery.
import { queryKeys } from '@/lib/queryClient';
// listResources loads the resources this user may see (mock of GET /api/resources).
import { listResources } from '@/services/resourceService';

// The filter values when nothing is chosen. An empty string means "any".
const EMPTY_FILTERS = { search: '', topicId: '', resourceType: '' };

/**
 * Keep the resources that match every filter. The list is small, so the
 * browser filters it at once. A large catalogue (the training library in
 * Step 5) sends the filters to the API instead.
 */
function filterResources(resources, { search, topicId, resourceType }) {
  // Turn the search text into a list of lower-case words.
  // trim() removes spaces at the ends, split(/\s+/) cuts at spaces,
  // and filter(Boolean) removes empty strings.
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  // filter() keeps a resource when the function returns true.
  return resources.filter((resource) => {
    // A topic is chosen and this resource has another topic: leave it out.
    if (topicId && resource.topicId !== topicId) return false;
    // A type is chosen and this resource has another type: leave it out.
    if (resourceType && resource.resourceType !== resourceType) return false;
    // Join the searchable fields into one lower-case text.
    const text = `${resource.title} ${resource.description} ${resource.provider}`.toLowerCase();
    // Keep the resource only if every search word is in the text.
    // With no search words, every() returns true, so all resources stay.
    return words.every((word) => text.includes(word));
  });
}

/** /resources: courses, videos and documents for the logged-in person. */
export default function ResourcesPage() {
  // The logged-in user. This page is inside RequireAuth, so user is never null here.
  const { user } = useAuth();
  // Glide the forest camera to the library's place.
  useWorldStation('resources');
  // The current filter values. setFilters changes them and renders the page again.
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  // true while the "Add a learning resource" modal is open.
  const [isAddOpen, setIsAddOpen] = useState(false);
  // The resource the user wants to remove, or null. When it is not null, the remove modal opens.
  const [resourceToRemove, setResourceToRemove] = useState(null);

  // useQuery calls listResources and keeps the answer in the cache under queryKeys.resources.
  // It returns an object with data, error, isPending, isError, isSuccess and refetch().
  const resourcesQuery = useQuery({ queryKey: queryKeys.resources, queryFn: listResources });

  // All resources from the server, or undefined while loading.
  const allItems = resourcesQuery.data?.items;
  // The resources that match the filters. useMemo filters again only when
  // allItems or filters change, not on every render.
  const visibleItems = useMemo(() => filterResources(allItems ?? [], filters), [allItems, filters]);
  // true if at least one filter has a value. some(Boolean) checks for any non-empty value.
  const isFiltered = Object.values(filters).some(Boolean);

  // The text under the heading. An admin sees the whole library; other roles see their department.
  const subtitle =
    user.role === ROLES.ADMIN
      ? 'Every course, video and document in the company library.'
      : 'Courses, videos and documents for your department and for everyone.';

  // world-page (index.css) lets the 3D forest show around the page; container-page centers the
  // content and adds side padding. The page paints no background of its own, so the forest stays.
  return (
    <div className="world-page container-page pt-6 lg:pt-10">
      {/* React 19 moves this <title> into the page <head> (the browser tab text). */}
      <title>Learning resources | SkillForge</title>

      {/* The page header over the forest: the title (h1), the text under it, and the */}
      {/* "Add document" button on the right (under the text on phones). */}
      <GroveHeader
        eyebrow="Library"
        title="Learning resources"
        description={subtitle}
        actions={
          // leftIcon={Plus} shows a plus icon in the button. A click opens the add modal.
          <Button variant="game" leftIcon={Plus} onClick={() => setIsAddOpen(true)}>
            Add document
          </Button>
        }
      />

      {/* Trainees only: the resources their trainer and manager added for them, before the library. */}
      {/* aria-labelledby names the section with its heading for screen readers. */}
      {user.role === ROLES.EMPLOYEE && (
        <section aria-labelledby="personal-resources-title" className="toon-panel mt-8 p-5 sm:p-7">
          {/* The heading with a gold book mark icon. */}
          <p className="grove-eyebrow">Just for you</p>
          <h2 id="personal-resources-title" className="mt-1 flex items-center gap-2 text-2xl">
            <BookMarked className="size-5 text-gold-700" aria-hidden="true" /> From your trainer and manager
          </h2>
          {/* The text under the heading. */}
          <p className="mt-1 text-sm text-slate-700">Documents, videos and links added for you only. Your trainer and manager see when you open them.</p>
          {/* The list: preview or download a PDF, open a video or a link in a new tab. */}
          <PersonalResources userId={user.id} className="mt-4" />
        </section>
      )}

      {/* The filter controls, on an ivory panel. The page keeps the */}
      {/* filter values (state), and ResourceFilters shows them and calls onChange with new values. */}
      {/* onClear sets every filter back to empty. isFiltered turns the "Clear" button on or off. */}
      <ResourceFilters
        className="toon-panel mt-6 p-4 sm:p-5"
        filters={filters}
        onChange={setFilters}
        onClear={() => setFilters(EMPTY_FILTERS)}
        isFiltered={isFiltered}
      />

      {/* The results area: one ivory panel with the resource cards. */}
      {/* It shows one of three states: loading, error or success. */}
      <div className="toon-panel mt-6 p-4 sm:p-6">
        {/* State 1: loading. isPending is true until the first answer comes. */}
        {resourcesQuery.isPending && (
          <div className="grid place-items-center py-16">
            <Spinner size="lg" label="Loading resources" />
          </div>
        )}

        {/* State 2: the request failed. Show the message and a way to recover. */}
        {resourcesQuery.isError && (
          <Alert variant="error" title="The resources could not be loaded">
            {/* The error message from the service. */}
            <p>{resourcesQuery.error.message}</p>
            {/* 401 means "not logged in": offer a login link. Any other error: offer "Try again", */}
            {/* which runs the query again with refetch(). */}
            {resourcesQuery.error.status === 401 ? (
              <Link to="/login" className={buttonClasses({ variant: 'outline', size: 'sm', className: 'mt-3' })}>
                Log in again
              </Link>
            ) : (
              <Button size="sm" variant="outline" className="mt-3" onClick={() => resourcesQuery.refetch()}>
                Try again
              </Button>
            )}
          </Alert>
        )}

        {/* State 3: the data is loaded. */}
        {resourcesQuery.isSuccess && (
          <>
            {/* role="status" makes screen readers announce the new count after each filter change. */}
            {/* total is the number of resources this user may see, before filtering. */}
            {/* toon-tag (index.css) draws it as a small white label. w-fit keeps it short. */}
            <p role="status" className="toon-tag w-fit text-sm">
              Showing {visibleItems.length} of {resourcesQuery.data.total} resources
            </p>

            {/* No resources at all: show an empty state. Its "action" prop is a */}
            {/* button that opens the add modal. */}
            {resourcesQuery.data.total === 0 && (
              <EmptyState
                className="mt-4"
                title="No resources yet"
                description="Share the first course, video or document with your colleagues."
                action={
                  <Button leftIcon={Plus} onClick={() => setIsAddOpen(true)}>
                    Add document
                  </Button>
                }
              />
            )}

            {/* There are resources, but the filters hide all of them: */}
            {/* show an empty state with a "Clear filters" button. */}
            {resourcesQuery.data.total > 0 && visibleItems.length === 0 && (
              <EmptyState
                className="mt-4"
                title="No resources match your filters"
                description="Try other words, or another topic or type."
                action={
                  <Button variant="outline" onClick={() => setFilters(EMPTY_FILTERS)}>
                    Clear filters
                  </Button>
                }
              />
            )}

            {/* Some resources match: show them like books on the shelf, in a grid of 1, 2 or 3 */}
            {/* columns by screen width. grid-cols-1 keeps long titles inside the card at 360px. */}
            {visibleItems.length > 0 && (
              <ul className="mt-5 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {/* One card per resource. key={resource.id} helps React track each item. */}
                {/* "grid" on the <li> makes every card fill the full row height. */}
                {/* onRemove={setResourceToRemove}: the card calls it with its resource, */}
                {/* and that opens the remove modal. */}
                {visibleItems.map((resource) => (
                  <li key={resource.id} className="grid">
                    <ResourceCard resource={resource} onRemove={setResourceToRemove} />
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>

      {/* The "Add a learning resource" dialog. open={isAddOpen} shows or hides it. */}
      {/* onClose runs when the user presses Escape, the X button or the dark area around the dialog. */}
      <Modal
        open={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        title="Add a learning resource"
        description="Share a course, video or document with your colleagues."
        size="lg"
      >
        {/* The form closes the modal on Cancel and after a resource is added. */}
        <AddResourceForm onCancel={() => setIsAddOpen(false)} onAdded={() => setIsAddOpen(false)} />
      </Modal>

      {/* The remove dialog. It is open while resourceToRemove is not null. */}
      {/* onClose sets it back to null, which closes the dialog. */}
      <RemoveResourceModal resource={resourceToRemove} onClose={() => setResourceToRemove(null)} />
    </div>
  );
}
