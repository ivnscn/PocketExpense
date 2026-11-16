---
name: pocketbase-schema
description: >-
  PocketBase v0.23+ database schema, JS migrations, API access rules, SQLite view collections, and
  server-side JSVM hooks. Invoke whenever creating or modifying collections, migrations, cron jobs,
  or backend logic in ./pb_migrations and ./pb_hooks.
---

# PocketBase v0.23+ Schema & JSVM Rules

## 1. Modern JSVM API Invariants (v0.23+)
PocketBase v0.23 introduced major breaking changes to its embedded Goja JavaScript engine. NEVER use legacy pre-v0.23 APIs:
- **Collections:** Use `$app.findCollectionByNameOrId("transactions")`, `new Collection({...})`, and `$app.save(collection)`.
- **Records:** Use `$app.findRecordById("transactions", id)`, `new Record(collection)`, `record.set("amount", 1250)`, and `$app.save(record)`.
- **Queries:** Use `$app.findRecordsByFilter("transactions", "user = {:uid} && deleted_at = ''", "-date", 50, 0, { uid: userId })`.
- **Cron Jobs:** Register recurring jobs via `cronAdd("daily_recurring", "0 1 * * *", () => { ... })` inside `./pb_hooks/main.pb.js`.

## 2. Core Collections & Schema Definition
Every migration in `./pb_migrations/<timestamp>_<name>.js` must define both `up` (`app => { ... }`) and `down` (`app => { ... }`) functions.

### Strict API Rules (Multi-Tenant Isolation)
Apply these exact rules to `accounts`, `categories`, `transactions`, `budgets`, and `recurring_rules`:
- `listRule`: `@request.auth.id != "" && user = @request.auth.id`
- `viewRule`: `@request.auth.id != "" && user = @request.auth.id`
- `createRule`: `@request.auth.id != "" && @request.body.user = @request.auth.id`
- `updateRule`: `@request.auth.id != "" && user = @request.auth.id && @request.body.user:isset = false`
- `deleteRule`: `@request.auth.id != "" && user = @request.auth.id`

### Collection Fields Specification
1. **`accounts`**
   - `user`: `relation` (required, `maxSelect: 1`, `cascadeDelete: true`, target: `users`)
   - `name`: `text` (required, min 1, max 60)
   - `type`: `select` (`checking`, `cash`, `card`, `savings`)
   - `initial_balance`: `number` (integer cents, `noDecimal: true`)
   - `currency`: `text` (default `"EUR"`, max 3)
   - `color`: `text` (hex color, max 7)
   - `archived`: `bool` (default `false`)

2. **`categories`**
   - `user`: `relation` (required, `maxSelect: 1`, `cascadeDelete: true`, target: `users`)
   - `name`: `text` (required, min 1, max 40)
   - `type`: `select` (`expense`, `income`)
   - `icon`: `text` (Lucide icon identifier, e.g., `"shopping-cart"`, `"utensils"`)
   - `color`: `text` (hex color, max 7)

3. **`transactions`**
   - `id`: `text` (15-char alphanumeric custom ID allowed so client-generated offline IDs match server IDs idempotently)
   - `user`: `relation` (required, `maxSelect: 1`, `cascadeDelete: true`, target: `users`)
   - `account`: `relation` (required, `maxSelect: 1`, `cascadeDelete: false`, target: `accounts`)
   - `to_account`: `relation` (optional, `maxSelect: 1`, populated only when `type = "transfer"`, target: `accounts`)
   - `category`: `relation` (optional, `maxSelect: 1`, `cascadeDelete: false`, target: `categories`)
   - `type`: `select` (`expense`, `income`, `transfer`)
   - `amount`: `number` (required, positive integer cents, `min: 1`, `noDecimal: true`)
   - `date`: `date` (required, ISO UTC string)
   - `note`: `text` (max 240)
   - `receipt`: `file` (`maxSelect: 1`, `maxSize: 5242880`, mimeTypes: `["image/jpeg", "image/png", "image/webp", "application/pdf"]`)
   - `recurring_rule`: `relation` (optional, `maxSelect: 1`, `cascadeDelete: false`, target: `recurring_rules`)
   - `occurrence_date`: `text` (optional, max 10, `YYYY-MM-DD` idempotency key for scheduled occurrences)
   - `foreign_amount_cents`: `number` (optional, integer cents in original foreign currency, `noDecimal: true`)
   - `foreign_currency`: `text` (optional, max 3, e.g. `"USD"`, `"GBP"`, `"CHF"`)
   - `deleted_at`: `date` (optional, used for soft-delete propagation across offline devices)

4. **`budgets`**
   - `user`: `relation` (required, `maxSelect: 1`, `cascadeDelete: true`, target: `users`)
   - `category`: `relation` (required, `maxSelect: 1`, `cascadeDelete: true`, target: `categories`)
   - `amount_limit`: `number` (required, positive integer cents, `min: 1`, `noDecimal: true`)
   - `period`: `select` (`monthly`, `weekly`)

5. **`recurring_rules`**
   - `user`: `relation` (required, `maxSelect: 1`, `cascadeDelete: true`, target: `users`)
   - `account`: `relation` (required, `maxSelect: 1`, `cascadeDelete: false`, target: `accounts`)
   - `category`: `relation` (required, `maxSelect: 1`, `cascadeDelete: false`, target: `categories`)
   - `name`: `text` (required, min 1, max 80 — e.g., `"iCloud+ 2TB"`, `"Affitto"`, `"Claude Pro"`)
   - `kind`: `select` (`subscription`, `direct_debit`, `recurring_income`, `installment`)
   - `type`: `select` (`expense`, `income`)
   - `original_amount`: `number` (required, positive integer cents in `original_currency`, `min: 1`, `noDecimal: true`)
   - `original_currency`: `select` (`EUR`, `USD`, `GBP`, `CHF` — default `"EUR"`)
   - `exchange_rate_micros`: `number` (optional integer rate multiplied by `1_000_000` for deterministic integer conversion when `original_currency != account.currency`, e.g., `925000` = `0.9250`)
   - `frequency`: `select` (`weekly`, `monthly`, `quarterly`, `yearly`)
   - `billing_day`: `number` (optional integer `1..31`, clamped to shorter month ends like Feb 28/29)
   - `next_run_date`: `date` (required, ISO date `YYYY-MM-DD`)
   - `active`: `bool` (`required: false` — never set `required: true` on PocketBase bool fields)
   - `auto_post`: `bool` (`required: false` — when `false`, waits for manual confirmation via `/api/recurring/run-due` with `ruleId`)
   - `note`: `text` (optional, max 240)

## 3. SQLite View Collections for Aggregations
For fast server-side monthly summaries without loading thousands of records, create `view` collections with `listRule: '@request.auth.id != "" && user = @request.auth.id'`:

```sql
SELECT
  (t.user || '_' || strftime('%Y-%m', t.date) || '_' || COALESCE(t.category, 'uncategorized')) AS id,
  t.user AS user,
  t.category AS category,
  t.type AS type,
  strftime('%Y-%m', t.date) AS month,
  SUM(t.amount) AS total_cents,
  COUNT(*) AS tx_count
FROM transactions t
WHERE t.deleted_at = ''
GROUP BY t.user, month, t.category, t.type

```

## 4. Receipt Protection & Hooks

- Set `receipt` field on `transactions` as **Protected** (`protected: true`) so files require a short-lived PocketBase file token (`pb.files.getToken()`) and cannot be guessed via public URLs.
- Add a `onRecordAfterCreateSuccess` hook in `./pb_hooks/main.pb.js` on the `users` collection to automatically seed default Italian categories (`Spesa`, `Ristoranti`, `Trasporti`, `Casa & Bollette`, `Salute`, `Svago`, `Stipendio`) and a default `Conto Principale` account for new users.
- Keep shared JSVM business logic in helper modules (e.g. `./pb_hooks/recurring_processor.js`, non-`.pb.js`) and `require(\`\${__hooks}/recurring_processor.js\`)` inside each callback, because PocketBase v0.23+ runs hooks, `cronAdd`, and `routerAdd` callbacks in isolated Goja VM contexts.
- Register `cronAdd("process_recurring_rules", "15 0 * * *", ...)` and authenticated endpoint `POST /api/recurring/run-due` (`$apis.requireAuth()`) to convert due `recurring_rules` into `transactions` with integer-only arithmetic (`Math.round((original_amount * exchange_rate_micros) / 1_000_000)`), enforce idempotency via `(recurring_rule, occurrence_date)`, and advance `next_run_date` with end-of-month clamping.

```

---