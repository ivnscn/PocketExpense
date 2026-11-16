import PocketBase from 'pocketbase';

const pbUrl =
  (import.meta.env.VITE_PB_URL as string | undefined) ||
  (typeof window !== 'undefined' ? window.location.origin : 'http://127.0.0.1:8090');

export const pb = new PocketBase(pbUrl);

// Allow multiple concurrent sync calls without auto-cancellation conflicts
pb.autoCancellation(false);
