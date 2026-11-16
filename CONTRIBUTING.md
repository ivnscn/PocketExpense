# Contributing to PocketExpense

Thank you for contributing to **PocketExpense**! Before making changes, review the authoritative system contract in [`AGENTS.md`](AGENTS.md) and the system deep-dive in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

When working in specialized areas, always read the matching domain skill first:
- **UI & Components:** [`.agents/skills/fintech-liquid-ui/SKILL.md`](.agents/skills/fintech-liquid-ui/SKILL.md)
- **Database, Migrations & Hooks:** [`.agents/skills/pocketbase-schema/SKILL.md`](.agents/skills/pocketbase-schema/SKILL.md)
- **Offline Storage & Sync:** [`.agents/skills/pwa-offline-sync/SKILL.md`](.agents/skills/pwa-offline-sync/SKILL.md)

---

## 1. Non-Negotiable Engineering Rules

1. **Integer-Only Cents Everywhere:** Never store, compute, or transmit money as floats. All monetary amounts across SQLite, PocketBase, Dexie, and Pinia must be integer cents (e.g., `1250` = `€12,50`). Format to localized strings strictly at the UI presentation layer via [`money.ts`](frontend/src/domain/money.ts).
2. **Strict File-Size Budgets & Separation of Concerns:**
   - `*.vue` components: **<= 300 lines** (target `< 220`). Keep `.vue` files purely presentational; push state to `frontend/src/composables/` and `frontend/src/stores/`.
   - `*.ts` modules: **<= 280 lines** (target `< 200`). Pure domain math and validation in `frontend/src/domain/` must have zero Vue, Pinia, Dexie, or PocketBase imports.
   - `pb_hooks/main.pb.js`: **< 80 lines**. Keep hook business logic in CommonJS files under [`pb_hooks/modules/`](pb_hooks/modules).
3. **Preserve the Zero-Knowledge E2EE Boundary:** Any sensitive user field (`amount`, `note`, `name`, `initial_balance`, `amount_limit`, `original_amount`, `foreign_amount_cents`, `tags`, `category_ids`, receipt blobs) must be encrypted via [`recordCipher.ts`](frontend/src/crypto/recordCipher.ts) / [`receiptCipher.ts`](frontend/src/crypto/receiptCipher.ts) and blinded (`0` or ciphertext) on the server.
4. **PocketBase `v0.23+` JSVM & Security Rules:**
   - Use modern APIs (`$app.findCollectionByNameOrId`, `new Record`, `$app.save`, `$app.findRecordsByFilter` with bound `{:param}` parameters).
   - Call ``require(`${__hooks}/modules/...`)`` **inside** each callback (isolated Goja VM contexts).
   - Never leave any collection rule as `null`. Always enforce `@request.auth.id != "" && user = @request.auth.id`.
5. **Liquid Glass × Revolut UI Invariants:**
   - Always use [`GlassSelect.vue`](frontend/src/components/ui/GlassSelect.vue) instead of native `<select>` or text chevrons (`▼`/`▾`).
   - Apply `font-variant-numeric: tabular-nums` to every figure, percentage, and date.
   - Never use violet/lavender gradients or scroll-reveal list animations.

---

## 2. Repository Quick Orientation

| Area | Path | Purpose |
| :--- | :--- | :--- |
| **Pure Domain Math** | [`frontend/src/domain/`](frontend/src/domain) | Integer cents, expression parser, FX micros, recurrence clamping, taxonomy & analytics |
| **Zero-Knowledge Crypto** | [`frontend/src/crypto/`](frontend/src/crypto) | `PBKDF2` + `AES-GCM 256-bit` vault keys, record cipher/decipher, `PKE2EE01` receipt cipher |
| **Offline Persistence** | [`frontend/src/db/dexie.ts`](frontend/src/db/dexie.ts) | `PocketExpenseDB` IndexedDB tables and `outbox` mutation queue |
| **Sync Engine** | [`frontend/src/services/sync/`](frontend/src/services/sync) | Idempotent outbox flush, cursor delta pull, Realtime SSE, client recurring runner |
| **State & Composables** | [`frontend/src/stores/`](frontend/src/stores), [`frontend/src/composables/`](frontend/src/composables) | Pinia stores (`auth`, `ui`, `finance/*`) and reusable form/UI composables |
| **UI Primitives** | [`frontend/src/components/ui/`](frontend/src/components/ui) | `GlassModal`, `GlassSelect`, `CurrencyInput`, `TactileKeypad` |
| **Backend Hooks** | [`pb_hooks/`](pb_hooks) | Thin `main.pb.js` entrypoint + modular JS modules (`securityMiddleware`, `userSeed`, `recurringEngine`) |
| **Schema Migrations** | [`pb_migrations/`](pb_migrations) | Versioned PocketBase v0.23+ JS migrations |

---

## 3. Local Development Workflow

### Option A: Hybrid Dev Mode (Vite HMR + Local PocketBase)

For rapid UI iteration with Hot Module Replacement:

1. Start PocketBase on `http://127.0.0.1:8090` (either via the local PocketBase `v0.25.9` binary `./pocketbase serve --http=127.0.0.1:8090` or via `docker compose up -d`).
2. Start the Vite dev server (proxies `/api` and `/_` to `http://127.0.0.1:8090` per [`frontend/vite.config.ts`](frontend/vite.config.ts)):

```bash
cd frontend
npm install
npm run dev
```

3. Open `http://localhost:5173`. Note that running `npm run build` outside Docker writes the production bundle directly into [`pb_public/`](pb_public).

### Option B: Full Single-Container Build

To verify the exact production artifact served by PocketBase inside Alpine:

```bash
docker compose up -d --build
```

The compiled app is served at `http://localhost:8090` and healthchecked at `http://localhost:8090/api/health`.

### Writing New PocketBase Migrations

1. Create a timestamped JS migration inside [`pb_migrations/`](pb_migrations) (e.g., `1732100000_feature_name.js`) implementing both `up` and `down` handlers inside `migrate((app) => { ... }, (app) => { ... })`.
2. Enforce strict tenant API rules (`listRule`, `viewRule`, `createRule`, `updateRule`, `deleteRule`) on all user-scoped collections and include `encrypted_payload` (`text`, `max: 16384`) if storing encrypted user fields.
3. Update [`dexie.ts`](frontend/src/db/dexie.ts) (bumping the Dexie schema version if adding tables or indexed fields), [`models.ts`](frontend/src/types/models.ts), [`recordCipher.ts`](frontend/src/crypto/recordCipher.ts), and [`recordDecipher.ts`](frontend/src/crypto/recordDecipher.ts) if syncing new fields or collections.

### Cleaning Local Build Artifacts & Test State (`scripts/clean-dev.sh`)

Use [`scripts/clean-dev.sh`](scripts/clean-dev.sh) to reset build caches or local development state cleanly:

| Command | Effect |
| :--- | :--- |
| `./scripts/clean-dev.sh` | Empties `pb_public/` (preserving `.gitkeep`), removes `frontend/dist/`, Vite cache (`.vite`), `*.tsbuildinfo`, and `.DS_Store` files |
| `./scripts/clean-dev.sh --deps` | Default cleanup + removes `frontend/node_modules/` |
| `./scripts/clean-dev.sh --db` | Default cleanup + deletes local `pb_data/` SQLite DB and uploads (prompts for confirmation) |
| `./scripts/clean-dev.sh --docker` | Default cleanup + runs `docker compose down --remove-orphans`, `docker image prune -f`, and `docker builder prune -f` |
| `./scripts/clean-dev.sh --all` | Equivalent to `--deps --db --docker` (use `-y` / `--yes` to skip prompt) |
| `./scripts/clean-dev.sh --dry-run --all` | Previews every path and command without deleting anything |

> [!CAUTION]
> **Never run `./scripts/clean-dev.sh --db` on a production host**—it permanently deletes `./pb_data/`.

---

## 4. Pre-PR Verification Checklist (Definition of Done)

Before opening a pull request or concluding a milestone, verify every check passes after your final edit:

1. **Line-Count Budget Audit:**

   ```bash
   wc -l pb_hooks/main.pb.js
   find frontend/src -name '*.vue' -exec wc -l {} + | sort -n
   find frontend/src -name '*.ts' -exec wc -l {} + | sort -n
   ```

   Confirm `pb_hooks/main.pb.js < 80`, all `*.vue <= 300`, and all `*.ts <= 280`.

2. **TypeScript Type Check & Production Bundle:**

   ```bash
   cd frontend
   npm run type-check
   npm run build
   ```

3. **Single-Container Docker Build & Healthcheck:**

   ```bash
   docker compose build
   docker compose up -d
   curl -fsS http://127.0.0.1:8090/api/health
   ```

4. **Multi-Device Responsive Verification:**
   Verify layout alignment, `GlassSelect` popovers, and touch/keyboard flows across:
   - **iPhone:** `390×844` (floating bottom bar, bottom sheets, `TactileKeypad`)
   - **iPad & Split View:** `1024×1366` and `500×1366`
   - **Mac Desktop:** `1440×900` (persistent `240px` sidebar, `N`, `⌘K`, `/`, `Esc`, `Enter` inline math)
