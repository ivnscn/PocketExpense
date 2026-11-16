# AGENTS.md — Self-Hosted Expense & Budget Tracker PWA

## 1. System Architecture & Dockerized Deployment Contract
- **Mandatory Dockerized Single-Container Deployment:** The entire application (PocketBase backend + compiled Vue 3 PWA frontend) MUST be packaged and deployed as a **single, self-contained Docker container** built via a multi-stage `Dockerfile` and orchestrated via `docker-compose.yml`.
  - **Stage 1 (Frontend Builder):** Node Alpine image compiles the Vue 3 + Vite PWA bundle (`dist/`).
  - **Stage 2 (Runtime):** Minimal Linux image (e.g., `alpine:latest`) containing the official PocketBase (`v0.23+`) Linux binary (`amd64` / `arm64` multi-arch compatible), `./pb_hooks`, `./pb_migrations`, and the copied static assets inside `/pb/pb_public`.
- **Zero External Service Dependencies:** Do NOT introduce separate Node.js, Python, Redis, or external database containers. SQLite (embedded in PocketBase) is the sole server-side database.
- **Persistence & Stateless Updates:**
  - `/pb/pb_data` (SQLite DB, uploaded receipts, local backups) MUST be mounted as a dedicated Docker volume (`./pb_data:/pb/pb_data`) so container rebuilds and image upgrades never touch user data.
  - `/pb/pb_public`, `/pb/pb_hooks`, and `/pb/pb_migrations` MUST be baked immutably into the Docker image during build time.
- **Reverse Proxy & Zero-Trust Ready:** Expose only internal container port `8090` (`EXPOSE 8090`) bound to localhost/overlay network (`127.0.0.1:8090:8090` or internal Docker network) so it sits cleanly behind a reverse proxy (Traefik, Caddy, or Cloudflare Tunnel) with automated HTTPS (required for Service Workers and PWA installation). Include a native Docker `HEALTHCHECK` hitting `/api/health`.
- **Frontend & Backend Stack:**
  - **Backend:** PocketBase (`v0.23+`) extended exclusively via modern JSVM APIs in `./pb_hooks` and `./pb_migrations` (`$app.findCollectionByNameOrId`, `new Record`, `$app.cron().add`).
  - **Frontend:** Vue 3 (`<script setup lang="ts">`), TypeScript (strict mode), Pinia, Tailwind CSS v4, Vite, and `vite-plugin-pwa` (Workbox).
  - **Offline-First & Sync Engine:** IndexedDB via `Dexie.js` acts as the local source of truth for instant UI rendering and offline mutations, syncing bi-directionally with the `pocketbase` JS SDK using an idempotent outbox queue (`pending | synced | failed`) and client-generated UUIDv7/deterministic record IDs.

---

## 2. Financial Domain Invariants (Strict)
- **Integer-Only Monetary Storage:** NEVER store, transmit, or compute monetary amounts as floating-point numbers. Store all values as **integer cents** (e.g., `1250` = `€12.50`) across SQLite, PocketBase collections, Dexie, and Pinia stores. Format to locale currency strings (`Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' })`) strictly at the presentation layer.
- **Strict Tenant Isolation:** Every user-scoped collection (`accounts`, `categories`, `transactions`, `budgets`) MUST enforce PocketBase API rules restricting list, view, create, update, and delete operations to `@request.auth.id != "" && user = @request.auth.id`.
- **Auditability & Soft Deletes:** Transactions must support soft deletion (`deleted_at` timestamp) so offline sync queues can reliably propagate deletions across Mac, iPad, and iPhone without ghost records reappearing.

---

## 3. Security & Zero-Knowledge Privacy (Strict)
- **Zero Public Collection Rules:** In PocketBase, `null` API rules mean public unauthenticated access. Every collection rule (`list`, `view`, `create`, `update`, `delete`) MUST explicitly require `@request.auth.id != ""` and ownership validation (`user = @request.auth.id`, or `id = @request.auth.id` on `users`).
- **Zero-Knowledge Client-Side Encryption (AES-GCM 256-bit):** Sensitive user financial data (`amount` payload, `note`, `account.name`, `category.name`, `recurring_rules.name`, and `receipt` file blobs) MUST be encrypted on the client using Web Crypto API (`AES-GCM` 256-bit) with a non-extractable `CryptoKey` derived via `PBKDF2` (600,000 iterations, SHA-256) from the user's password + per-user random salt (`crypto_salt`). The server/admin MUST NEVER receive the encryption key or plaintext sensitive fields.
- **SQL Injection & Path Traversal Prevention:** All PocketBase JSVM queries in `./pb_hooks` MUST strictly use bound parameters (`{:paramName}`), never string concatenation. Any file or route parameter handling MUST sanitize paths and reject `..`, `/`, or null bytes.
- **No Sensitive Logging:** Never log request bodies, passwords, tokens, or decrypted payloads in `pb_hooks` or browser `console.*` in production builds.
- **Container Hardening:** Run PocketBase as a non-root user inside the Alpine Docker image (`USER pocketbase`, `UID 1000`), set `chmod 700` on `/pb/pb_data`, and disable PocketBase public self-registration if configured via env (`DISABLE_SIGNUP=true` optional flag).

---

## 4. UI/UX & Multi-Device Ergonomics (Apple Ecosystem + Revolut Fintech)
Whenever creating, modifying, or styling any Vue component, view, modal, or layout, **ALWAYS load and follow `.agents/skills/fintech-liquid-ui/SKILL.md`** alongside these mandatory platform rules:

### Visual Language: Revolut Clarity × Apple Liquid Glass
- **Layered Translucent Materials:** Use Apple Liquid Glass material hierarchy (`backdrop-filter: blur(20px) saturate(180%)` with subtle specular `1px` inner/outer borders `rgba(255, 255, 255, 0.22)` in dark mode and `rgba(255, 255, 255, 0.65)` in light mode) for floating navigation bars, sheets, modals, and quick-action pills. Keep primary data surfaces (transaction lists, numeric cards) high-contrast and legible without excessive transparency noise.
- **Revolut-Style Financial Hierarchy:**
  - Hero balance card with large, crisp typography, net monthly delta pill, and 3–4 circular quick-action buttons (`+ Spesa`, `+ Entrata`, `Trasferisci`, `Analisi`).
  - Category budgets rendered as sleek horizontal progress pills with subtle threshold color shifts (neutral slate/blue under 75%, warm amber 75–95%, muted crimson >95%).
  - Mandatory `font-variant-numeric: tabular-nums` on all currency figures, percentages, and dates to prevent layout jitter.
- **Native System Theme & PWA Polish:** Support automatic `prefers-color-scheme` (Light & Dark) plus manual override. Configure `<meta name="theme-color">` dynamically to match the top glass bar so Safari/macOS window titlebars blend seamlessly into the app canvas.

### Cross-Device Adaptive Layout (iPhone, iPad, Mac)
The app is used equally across **iPhone, iPad, and Mac**. Never build a mobile-only layout stretched onto desktop, nor a cramped desktop table shrunk onto mobile:
- **iPhone (`< 768px` — Touch & Thumb-Zone First):**
  - Bottom floating Liquid Glass tab bar with centered primary `+` quick-entry action button.
  - Modals and transaction creation open as bottom sheets (`rounded-t-3xl`) with a custom haptic-style numeric keypad for one-handed entry.
  - Strictly respect `env(safe-area-inset-top)` and `env(safe-area-inset-bottom)` for standalone Home Screen PWA mode.
- **iPad (`768px – 1199px` — Split View & Touch + Trackpad/Pencil):**
  - Adaptive translucent left sidebar (`NavigationSplitView` style) collapsing smoothly in iPadOS Split View / Slide Over (`< 768px` viewport width).
  - Two-column master-detail or card grid layout (e.g., Analytics & Budgets alongside recent Transactions) supporting both `44×44px` minimum touch targets and hover states for Magic Keyboard / Trackpad.
- **Mac (`>= 1200px` — Desktop Productivity & Keyboard-First):**
  - Persistent translucent macOS-style sidebar + multi-column bento dashboard grid (Balance/Accounts, Monthly Cashflow Chart, Category Budgets, Recent Transactions).
  - **Full Keyboard Navigation & Shortcuts:** `Cmd+K` (or `/`) for instant command palette / transaction search, `N` to open quick transaction modal, `Esc` to close sheets/modals, and `Enter` to submit forms. Transaction modal uses native keyboard input with instant math expression evaluation (e.g., typing `12.50 + 4` resolves to `1650` cents).

---

## 5. Code Maintainability, Modularity & File Size Budgets (Strict)
Code MUST remain human-readable, modular, and strictly separated by responsibility:
- **Hard File Line Budgets:**
  - **Vue SFC (`*.vue`) ceiling:** Max `300 lines` (target `< 220 lines`). Decompose large views and modals into focused domain sub-components (`frontend/src/components/<domain>/`) and `use*.ts` composables (`frontend/src/composables/use*.ts`).
  - **TypeScript (`*.ts`) ceiling:** Max `280 lines` (target `< 200 lines`). Split large stores, crypto modules, and sync engines into single-responsibility modules (e.g., `outboxFlush.ts`, `deltaPull.ts`, `realtimeSubscriber.ts`).
  - **PocketBase Hooks (`pb_hooks/`):** Keep `pb_hooks/main.pb.js` concise (`< 80 lines`) as a thin entrypoint, splitting hook logic into modular CommonJS files inside `pb_hooks/modules/` (`securityMiddleware.js`, `userSeed.js`, `recurringEngine.js`) loaded via `require(`${__hooks}/modules/...`)` inside each callback.
- **Clean Architecture Boundaries & Strict Separation of Concerns:**
  - `.vue` components handle **presentation and user interaction only**—never raw IndexedDB/Dexie queries, Web Crypto primitives, or multi-step currency/date math.
  - Pure domain logic (integer-cent math, currency conversion, recurring date clamping, validation) MUST live exclusively in pure, side-effect-free TypeScript modules under `frontend/src/domain/` (`money.ts`, `recurrence.ts`, `taxonomy.ts`, `validation.ts`) without Vue, Pinia, Dexie, or PocketBase dependencies.
- **No Dead Code or Duplicate Helpers:** Consolidate repeated formatting, icon mapping, and modal boilerplate into shared utilities and base UI primitives (`GlassModal`, `GlassSelect`, `CurrencyInput`, `TactileKeypad`).

---

## 6. Agent Execution & Verification Protocol
1. **Skill Loading:**
   - UI/CSS/Component work → Load `.agents/skills/fintech-liquid-ui/SKILL.md`.
   - Database/Migrations/Hooks/SQLite Views → Load `.agents/skills/pocketbase-schema/SKILL.md`.
   - Offline storage/Sync/Service Worker → Load `.agents/skills/pwa-offline-sync/SKILL.md`.
2. **No Mock Data in Production Paths:** Seed realistic development fixtures only via a dedicated `./pb_hooks` dev-seed command or script, never hardcoded inside Vue components.
3. **Definition of Done:**
   - All `.vue`, `.ts`, and `pb_hooks/main.pb.js` files strictly comply with Section 5 file-size budgets.
   - All TypeScript types compile cleanly (`npm run type-check`).
   - Vite production bundle builds cleanly (`npm run build`).
   - Docker image builds cleanly (`docker compose build`) and container passes `/api/health` check with persistent `pb_data` volume mounted.
   - Responsive behavior is verified across mobile (`390×844`), tablet (`1024×1366` + Split View `500×1366`), and desktop (`1440×900`) viewports.