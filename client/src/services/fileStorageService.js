// wait(ms) returns a Promise that resolves after ms milliseconds (fake network time).
import { wait } from '@/lib/wait';
// Checks the session, like the auth middleware of the future API.
import { requireRequestUser } from '@/services/mockSession';

// How long this fake request takes, in milliseconds.
const LATENCY_MS = 300;

/**
 * File storage: the only part of the app that will know where uploaded
 * files live.
 *
 * Phase 1 has no file storage, so getStorageStatus() reports
 * "not connected" and the upload options stay switched off.
 *
 * Phase 2 (Supabase Storage):
 * - The Express API holds the Supabase service-role key. The React app never
 *   does: anyone can read the JavaScript that a browser downloads.
 * - The buckets are private. The API checks who may see a file, then returns
 *   a signed URL that works for a few minutes.
 * - The database stores the bucket and the path of each file, never a URL.
 * - GET /api/storage/status returns { connected: true, provider: 'supabase' }
 *   when the API has its Supabase settings, and the video upload option
 *   in the "Add document" dialog switches on.
 */

/**
 * GET /api/storage/status
 * 200:     { connected: boolean, provider: 'supabase' | null }
 * 401:     UNAUTHENTICATED
 */
export async function getStorageStatus() {
  // Pretend the request travels over the network.
  await wait(LATENCY_MS);
  // Only logged-in users may ask. This throws a 401 ApiError when the session is not valid.
  requireRequestUser();
  // Phase 1 has no storage, so always answer "not connected" with no provider.
  return { connected: false, provider: null };
}
