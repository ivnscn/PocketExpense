---
name: pwa-offline-sync
description: >-
  Offline-first IndexedDB storage (Dexie.js), idempotent Outbox sync engine, Workbox service worker
  configuration, and multi-device conflict resolution across Mac, iPad, and iPhone. Invoke whenever
  working on local persistence, Pinia stores, sync queues, service workers, or offline receipts.
---

# PWA Offline-First & Multi-Device Sync Architecture

## 1. Core Architectural Principle: Local-First Read/Write
The UI NEVER awaits a network request to PocketBase before updating the screen:
1. User creates, edits, or soft-deletes a transaction -> Written immediately to **IndexedDB (`Dexie.js`)** + **Outbox table** -> Pinia reactive state updates in `< 10ms`.
2. Background `SyncEngine` flushes the Outbox queue to PocketBase whenever `navigator.onLine` is true, on app foreground (`visibilitychange`), and via PocketBase Realtime SSE subscriptions (`pb.collection('transactions').subscribe('*', ...)`).

## 2. Deterministic 15-Char Record IDs (Idempotency)
PocketBase expects 15-character alphanumeric IDs (`^[a-z0-9]{15}$`).
- Generate the 15-char ID **on the client** at creation time (`generatePbId()`).
- Pass that exact `id` in the PocketBase `create({ id, ... })` payload.
- If a flaky mobile connection times out after the server already saved the record, retrying the same `id` returns a `400` unique constraint error, which the Outbox treats as `already_synced` rather than creating a duplicate transaction.

## 3. Dexie.js Database Schema (`src/db/dexie.ts`)

```typescript
import Dexie, { type Table } from 'dexie';

export interface OutboxEntry {
  seq?: number; // Auto-incremented local queue order
  id: string; // Target record ID (15-char PB ID)
  collection: 'accounts' | 'categories' | 'transactions' | 'budgets';
  operation: 'create' | 'update' | 'delete';
  payload: Record<string, unknown>;
  receiptBlob?: Blob; // Stored locally until uploaded
  status: 'pending' | 'syncing' | 'failed';
  retryCount: number;
  createdAt: number;
  lastError?: string;
}

```

- Index `transactions` by `id, date, category, account, deleted_at, updated` for instant client-side monthly filtering and balance computation.
- Store `lastSyncCursor` (ISO timestamp per collection) in a `meta` Dexie table to perform incremental delta pulls (`filter: 'updated >= "2026-11-16 10:00:00.000Z"'`) instead of re-downloading the entire database on every app launch.

## 4. Conflict Resolution (Last-Write-Wins)
Because the user switches seamlessly between **Mac, iPad, and iPhone**:

- Compare ISO `updated` timestamps during pull sync.
- If a record in the local `outbox` has `status === 'pending'` for the same `id`, **do NOT overwrite** the local record during a pull sync until the local mutation has been pushed.
- Soft deletions (`deleted_at` populated) win over concurrent edits if `deleted_at > local.updated`.

## 5. Vite PWA & Apple iOS/macOS Standalone Rules (`vite.config.ts`)

- Configure `vite-plugin-pwa` with `registerType: 'autoUpdate'` and Workbox `NetworkFirst` strategy for `/api/*` (falling back cleanly to IndexedDB) and `CacheFirst` for static assets (`js`, `css`, `woff2`, icons).
- **NEVER cache `/api/files/*` tokens** in Service Worker; fetch protected receipt images via `pb.files.getURL(record, filename, { token })` and cache blobs explicitly in IndexedDB if offline viewing is requested.
- Manifest (`manifest.webmanifest`) requirements for Apple devices:
  - `display: "standalone"`
  - `start_url: "/"`
  - `background_color: "#0B0D10"` (matches dark canvas to prevent white flash on iOS launch)
  - Include `apple-touch-icon` (`180×180` PNG, opaque background—iOS renders transparency as black).

```

---