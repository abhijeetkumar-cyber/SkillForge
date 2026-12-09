// useMutation changes data on the server. useQueryClient gives access to the TanStack Query cache.
import { useMutation, useQueryClient } from '@tanstack/react-query';
// toast shows a small pop-up message in a corner of the screen.
import toast from 'react-hot-toast';
// A trash can icon from the lucide-react icon set.
import { Trash2 } from 'lucide-react';
// Shared UI building blocks: a button and a dialog window.
import { Button, Modal } from '@/components/ui';
// The cache keys of TanStack Query.
import { queryKeys } from '@/lib/queryClient';
// The error class the services throw when the API answers with an error.
import { ApiError } from '@/services/apiError';
// The service function that removes a resource.
import { removeResource } from '@/services/resourceService';

/** Asks before a resource is removed. Open when "resource" is not null. */
// resource: the resource to remove, or null when the dialog is closed.
// onClose: a function from the parent that closes the dialog.
export default function RemoveResourceModal({ resource, onClose }) {
  // The TanStack Query cache, so we can update the cached resource list.
  const queryClient = useQueryClient();

  // Set up the "remove" request. removal.mutate(id) starts it.
  // removal.isPending is true while it runs.
  const removal = useMutation({
    // The function that does the work. It gets the value passed to mutate().
    mutationFn: removeResource,
    // Runs after a successful request. The second argument is the value passed to mutate(): the id.
    onSuccess: (_result, removedId) => {
      // Take the card out of the cached list at once, then fetch the list
      // again in the background to be sure it matches the server.
      // setQueryData changes the cache directly. If there is no cached list, leave it.
      queryClient.setQueryData(queryKeys.resources, (list) =>
        list ? { items: list.items.filter((item) => item.id !== removedId), total: list.total - 1 } : list,
      );
      // invalidateQueries marks the list as old, so it is loaded again from the server.
      queryClient.invalidateQueries({ queryKey: queryKeys.resources });
      // Tell the person that it worked.
      toast.success('The resource was removed.');
      // Close the dialog.
      onClose();
    },
    // Runs when the request fails. Show the API message, or a general one.
    // The dialog stays open, so the person can try again.
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : 'The resource could not be removed. Try again.');
    },
  });

  // The dialog. Boolean(resource) is true when there is a resource, so the dialog is open.
  // title and description: the heading and the text under it.
  // footer: the buttons at the bottom, passed as JSX in a prop.
  return (
    <Modal
      open={Boolean(resource)}
      onClose={onClose}
      title="Remove this resource?"
      description="Everyone who can see it loses the link."
      size="sm"
      footer={
        <>
          {/* Cancel closes the dialog. It is disabled while the removal runs. */}
          <Button variant="outline" onClick={onClose} disabled={removal.isPending}>
            Cancel
          </Button>
          {/* The red "Remove" button. A click starts the mutation with the id of the resource. */}
          {/* While it runs, it shows a spinner and the text "Removing". */}
          <Button
            variant="danger"
            leftIcon={Trash2}
            isLoading={removal.isPending}
            loadingText="Removing"
            onClick={() => removal.mutate(resource.id)}
          >
            Remove
          </Button>
        </>
      }
    >
      {/* The body text with the resource title in bold. */}
      {/* "?." is needed because resource is null while the dialog is closed. */}
      <p className="text-sm text-slate-600">
        <span className="font-semibold text-ink">{resource?.title}</span> will be removed from the learning
        resources.
      </p>
    </Modal>
  );
}
