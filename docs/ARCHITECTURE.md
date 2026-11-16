# System & Domain Architecture

PocketExpense is engineered around **strict separation of concerns**, **deterministic integer financial arithmetic**, **Zero-Knowledge client-side encryption**, and **offline-first multi-device sync**.

---

## 1. Annotated Repository Map

```text
PocketExpense/
├── AGENTS.md                           # Authoritative engineering contract & invariants
├── Dockerfile                          # Multi-stage build (Node 22 Alpine -> Alpine 3.21 + PocketBase v0.25.9)
├── docker-compose.yml                  # Single-container orchestration (:8090 bound to 127.0.0.1, ./pb_data)
├── README.md                           # Project overview, Quick Start, keyboard shortcuts, PWA setup
├── CONTRIBUTING.md                     # Developer onboarding, workflow, migrations & QA checklist
├── docs/
│   ├── ARCHITECTURE.md                 # System design, repository map & E2EE data boundaries
│   └── DEPLOYMENT.md                   # HTTPS reverse proxies, hardening, backups & disaster recovery
├── .agents/skills/                     # Domain guidelines for UI, PocketBase JSVM & PWA sync
│   ├── fintech-liquid-ui/SKILL.md
│   ├── pocketbase-schema/SKILL.md
│   └── pwa-offline-sync/SKILL.md
├── pb_hooks/
│   ├── main.pb.js                      # Thin PocketBase JSVM entrypoint (71 lines)
│   └── modules/                        # Modular CommonJS hook modules loaded per callback
│       ├── securityMiddleware.js       # chmod 700, CSP/security headers, DISABLE_SIGNUP, ID guards
│       ├── userSeed.js                 # Default Italian taxonomy/account seeding & recurring defaults
│       └── recurringEngine.js          # Server-side recurring engine (non-E2EE rules) & EOM clamping
├── pb_migrations/                      # Idempotent PocketBase v0.23+ JS schema migrations (up/down)
│   ├── 1731700000_init_collections.js
│   ├── 1731800000_recurring_rules.js
│   ├── 1731900000_e2ee_security_hardening.js
│   └── 1732000000_custom_taxonomy.js
├── pb_public/                          # Local Vite production output (Docker builds copy /app/dist here)
├── scripts/
│   └── clean-dev.sh                    # Local build, cache, DB & Docker cleanup utility
└── frontend/
    ├── vite.config.ts                  # Vite + Tailwind v4 + Workbox PWA config
    └── src/
        ├── domain/                     # Pure, framework-free TypeScript domain logic
        │   ├── money.ts                # Integer-cent formatting, expression parser & micros FX math
        │   ├── recurrence.ts           # Date clamping, period ranges & monthly normalization
        │   ├── taxonomy.ts             # Account/transaction type seeds, net-worth & budget scope matching
        │   ├── validation.ts           # Currency expression tokenizer & array field parsing
        │   └── analytics.ts            # Day grouping, cashflow series & budget progress math
        ├── crypto/                     # Web Crypto API Zero-Knowledge E2EE modules
        │   ├── e2ee.ts                 # Public barrel re-exporting vault, record & receipt crypto
        │   ├── vaultKey.ts             # PBKDF2 (600k SHA-256), AES-GCM 256, PKEX recovery keys, IndexedDB store
        │   ├── recordCipher.ts         # Encrypts payloads & blinds server numeric fields to 0
        │   ├── recordDecipher.ts       # Decrypts server records & flags legacy unencrypted records for upgrade
        │   └── receiptCipher.ts        # Binary PKE2EE01 AES-GCM envelope for JPG/PNG/WEBP/PDF receipts
        ├── db/
        │   └── dexie.ts                # PocketExpenseDB IndexedDB schema (v4) & outbox table
        ├── services/
        │   ├── pocketbase.ts           # Shared PocketBase SDK client (autoCancellation disabled)
        │   ├── syncEngine.ts           # Orchestrator tying outbox flush, delta pull, SSE & recurring runner
        │   ├── vaultAuthHelper.ts      # Login/unlock verification & crypto_salt bootstrap
        │   └── sync/
        │       ├── outboxFlush.ts      # Idempotent FIFO outbox queue (pending -> synced/failed)
        │       ├── deltaPull.ts        # Cursor-based incremental pulls & automatic E2EE upgrade
        │       ├── realtimeSubscriber.ts # PocketBase Realtime SSE listener with LWW merge
        │       ├── recurringRunner.ts  # Client-side due recurring execution for E2EE rules
        │       └── syncShared.ts       # Collection list, Dexie helpers & deterministic default seeding
        ├── stores/                     # Pinia state stores (auth, ui, finance + modular finance actions)
        ├── composables/                # Form state, analytics metrics, dropdown positioning & shortcuts
        └── components/                 # Vue 3 SFCs (views, ui primitives, modals, layout, domain rows)
```

---

## 2. The 5 Non-Negotiable Engineering Invariants

### 1. Integer-Only Monetary Storage & Deterministic FX Math
- **No Floating-Point Money:** Every amount across SQLite, PocketBase collections, Dexie IndexedDB, and Pinia stores is stored and computed strictly as **integer cents** (e.g., `1250` represents `€12,50`).
- **Deterministic Foreign Exchange:** Multi-currency recurring rules (`EUR`, `USD`, `GBP`, `CHF`) store exchange rates as integer `exchange_rate_micros` scaled by `1_000_000` (e.g., `925000` = `0.9250`). Both [`money.ts`](../frontend/src/domain/money.ts) (`computeConvertedAmountCents`) and [`recurringEngine.js`](../pb_hooks/modules/recurringEngine.js) (`computeAccountAmountCents`) apply:
  `Math.max(1, Math.round((originalAmountCents * exchangeRateMicros) / 1_000_000))`.
- **Presentation-Only Formatting:** Conversion to localized strings (`Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' })`) happens solely in [`money.ts`](../frontend/src/domain/money.ts) (`formatCentsToEUR`, `formatHeroBalance`, `formatForeignCents`).

### 2. Strict File-Size Budgets & Clean Boundaries
- **Hard Line Limits:**
  - `*.vue` Single-File Components: **max `300` lines** (target `< 220`).
  - `*.ts` TypeScript modules: **max `280` lines** (target `< 200`).
  - `pb_hooks/main.pb.js`: **max `80` lines** (currently `71` lines), delegating logic to [`pb_hooks/modules/`](../pb_hooks/modules).
- **Pure Domain Isolation:** Modules inside [`frontend/src/domain/`](../frontend/src/domain) must remain free of Vue, Pinia, Dexie, and PocketBase imports so financial and date logic stays testable and side-effect free.
- **Presentation Separation:** `.vue` files delegate business state and persistence to composables (`frontend/src/composables/`) and Pinia stores (`frontend/src/stores/`), never calling Dexie or Web Crypto APIs directly.

### 3. Zero-Knowledge E2EE Boundary

When a user signs up or unlocks their vault, [`vaultKey.ts`](../frontend/src/crypto/vaultKey.ts) derives a **non-extractable `CryptoKey` (`AES-GCM` 256-bit)** via `PBKDF2` (`600,000` iterations, `SHA-256`) from `password + users.crypto_salt`, persists the non-extractable handle inside IndexedDB (`db.vault_keys`), and verifies decryption correctness against `users.e2ee_verifier` (`{"v":1,"vault":"pocketexpense"}`). Users can also derive/export an offline **Recovery Key** formatted as `PKEX-XXXX-...`.

[`recordCipher.ts`](../frontend/src/crypto/recordCipher.ts) and [`receiptCipher.ts`](../frontend/src/crypto/receiptCipher.ts) enforce the following server vs. client boundary:

| Collection | Encrypted in `encrypted_payload` (`enc:v1:...`) | Blinded / Overwritten on Server | Plaintext Routing & Sync Metadata |
| :--- | :--- | :--- | :--- |
| **`account_types`** | `name`, `code`, `icon`, `color`, `include_in_net_worth` | `name` replaced with `enc:v1:...` ciphertext | `id`, `user`, `sort_order`, `archived`, `created`, `updated` |
| **`transaction_types`** | `name`, `code`, `applies_to`, `icon`, `color` | `name` replaced with `enc:v1:...` ciphertext | `id`, `user`, `applies_to`, `sort_order`, `archived`, `created`, `updated` |
| **`accounts`** | `name`, `initial_balance`, `account_type`, `icon`, `include_in_net_worth` | `name` -> `enc:v1:...`, `initial_balance` -> `0` | `id`, `user`, `type` (mapped to `custom` for user types), `currency`, `color`, `archived`, `sort_order`, `updated` |
| **`categories`** | `name`, `parent` | `name` replaced with `enc:v1:...` ciphertext | `id`, `user`, `type`, `icon`, `color`, `sort_order`, `archived`, `updated` |
| **`transactions`** | `amount`, `note`, `foreign_amount_cents`, `foreign_currency`, `expense_type`, `tags`; **`receipt`** file wrapped in binary `PKE2EE01` AES-GCM header | `amount` -> `0`, `foreign_amount_cents` -> `0`, `foreign_currency` -> `""`, `tags` -> `""`, `note` -> `enc:v1:...` | `id`, `user`, `account`, `to_account`, `category`, `type`, `date`, `recurring_rule`, `occurrence_date`, `deleted_at`, `updated` |
| **`budgets`** | `name`, `amount_limit`, `scope_type`, `category_ids`, `expense_type`, `start_date`, `end_date`, `rollover_unused`, `icon`, `color` | `name` -> `enc:v1:...` (if non-empty), `amount_limit` -> `0`, `categories_json` -> `"[]"` | `id`, `user`, `category`, `period`, `sort_order`, `archived`, `updated` |
| **`recurring_rules`** | `name`, `original_amount`, `note`, `expense_type` | `name` -> `enc:v1:...`, `note` -> `enc:v1:...`, `original_amount` -> `0` | `id`, `user`, `account`, `category`, `kind`, `type`, `original_currency`, `exchange_rate_micros`, `frequency`, `billing_day`, `next_run_date`, `active`, `auto_post`, `updated` |

> [!NOTE]
> **E2EE Recurring Execution Split:** Because PocketBase cannot decrypt `recurring_rules.encrypted_payload` on the server, [`recurringEngine.js`](../pb_hooks/modules/recurringEngine.js) skips rules that have `encrypted_payload` set, and [`recurringRunner.ts`](../frontend/src/services/sync/recurringRunner.ts) evaluates and enqueues due encrypted occurrences automatically whenever the user opens or syncs the unlocked PWA.

### 4. PocketBase `v0.23+` JSVM & Multi-Tenant Isolation
- **Modern APIs Only:** Backend hooks and migrations strictly use PocketBase v0.23+ APIs (`$app.findCollectionByNameOrId`, `new Record`, `$app.save`, `$app.findRecordsByFilter` with bound `{:param}` parameters).
- **Per-Callback `require`:** Because PocketBase v0.23+ runs hook, `cronAdd`, and `routerAdd` callbacks in isolated Goja VM contexts, [`pb_hooks/main.pb.js`](../pb_hooks/main.pb.js) resolves helper modules via ``require(`${__hooks}/modules/...`)`` inside every callback.
- **Zero Public Collection Rules:** Every user-owned collection enforces non-null tenant rules (`@request.auth.id != "" && user = @request.auth.id` and `@request.body.user:isset = false` on updates). `transactions.receipt` is marked `protected: true` and accepts `application/octet-stream` for `PKE2EE01` encrypted attachments.

### 5. UI/UX Invariants (Apple Liquid Glass × Revolut)
- **Custom `GlassSelect` Always:** Native HTML `<select>` elements and literal `▼` / `▾` characters are forbidden; all selects use [`GlassSelect.vue`](../frontend/src/components/ui/GlassSelect.vue) (`role="combobox"` + `<Teleport to="body">`).
- **Tabular Numerals Everywhere:** All monetary totals, deltas, percentages, and dates enforce `font-variant-numeric: tabular-nums`.
- **Palette & Motion Discipline:** Cobalt (`#0066FF`), Teal (`#0D9488`), Amber (`#D97706`), and Crimson (`#E11D48`) are used semantically—never violet/lavender gradients or scroll-reveal list animations.

---

## 3. Offline-First Sync Engine Lifecycle

```mermaid
flowchart TD
    UI["Vue Component + Pinia Store"] -->|"1. Instant local write (< 10ms) with 15-char generatePbId()"| Dexie[("IndexedDB: PocketExpenseDB")]
    UI -->|"2. Append mutation"| Outbox["IndexedDB Outbox (status: pending)"]
    Outbox -->|"3. outboxFlush.ts + recordCipher.ts / receiptCipher.ts"| PB["PocketBase API (/api/collections/*)"]
    PB -->|"4. Realtime SSE (realtimeSubscriber.ts) & Cursor Pull (deltaPull.ts)"| Decipher["recordDecipher.ts (AES-GCM Decrypt)"]
    Decipher -->|"5. Last-Write-Wins merge (skips pending outbox IDs)"| Dexie
```

1. **Optimistic Local Write:** Pinia store actions write immediately to `Dexie` tables (`account_types`, `transaction_types`, `accounts`, `categories`, `transactions`, `budgets`, `recurring_rules`) and enqueue an `OutboxEntry` using a client-generated 15-character ID (`generatePbId()`).
2. **Idempotent Outbox Flush ([`outboxFlush.ts`](../frontend/src/services/sync/outboxFlush.ts)):** Encrypts payloads via `encryptRecordPayload` (and receipts via `encryptReceiptBlob`), then pushes sequentially to PocketBase. If a flaky mobile network retries a `create` that already landed on the server (`HTTP 400`), `outboxFlush.ts` fetches the existing server record by ID and reconciles cleanly without creating duplicates.
3. **Incremental Delta Pull & Realtime SSE ([`deltaPull.ts`](../frontend/src/services/sync/deltaPull.ts), [`realtimeSubscriber.ts`](../frontend/src/services/sync/realtimeSubscriber.ts)):** Uses per-collection `cursor_<collection>` timestamps in `db.meta` to pull only modified records (`updated >= {:cursor}`), decrypts payloads, upgrades any legacy unencrypted server records automatically (`buildServerEncryptionUpgradePayload`), and merges via Last-Write-Wins while protecting any IDs currently `pending`/`syncing` in `db.outbox`. Soft deletions (`deleted_at`) propagate deterministically across Mac, iPad, and iPhone.
