# PocketExpense

**Self-hosted, offline-first personal expense & budget tracker PWA** built as a single Docker container with **PocketBase** and **Vue 3**, secured by **Zero-Knowledge client-side encryption** (`AES-GCM 256-bit`).

![Vue 3.5 + TypeScript](https://img.shields.io/badge/Frontend-Vue_3.5_%2B_TypeScript-0066FF?style=flat-square)
![Tailwind CSS v4](https://img.shields.io/badge/Styling-Tailwind_CSS_v4-0284C7?style=flat-square)
![PocketBase v0.25.9](https://img.shields.io/badge/Backend-PocketBase_v0.25.9-0D9488?style=flat-square)
![Dexie.js IndexedDB](https://img.shields.io/badge/Offline-Dexie.js_IndexedDB-059669?style=flat-square)
![E2EE AES-GCM 256](https://img.shields.io/badge/Privacy-AES--GCM_256--bit_E2EE-111827?style=flat-square)
![Docker Single Container](https://img.shields.io/badge/Deploy-Single--Container_Docker-2496ED?style=flat-square)

---

## Key Capabilities

- **Single-Container Self-Hosted Deployment:** Multi-stage `Dockerfile` compiles the Vue 3 + Vite PWA bundle into `/pb/pb_public` and serves it directly from PocketBase (`:8090`) alongside embedded SQLite (`/pb/pb_data`), JSVM hooks (`/pb/pb_hooks`), and schema migrations (`/pb/pb_migrations`). Zero external Node.js, Redis, or database containers.
- **Zero-Knowledge Client-Side Encryption (E2EE):** Derives a non-extractable `AES-GCM` 256-bit `CryptoKey` in the browser via Web Crypto `PBKDF2` (`600,000` SHA-256 iterations) + per-user random `crypto_salt`. Encrypts sensitive fields (`amount`, `note`, `name`, `initial_balance`, `amount_limit`, `original_amount`, `foreign_amount_cents`, `tags`, `category_ids`) into `encrypted_payload` (`enc:v1:<iv>:<ciphertext>`) while blinding server numeric columns to `0`. Protected receipts (`JPG`, `PNG`, `WEBP`, `PDF`) are encrypted client-side into `PKE2EE01` binary blobs before upload.
- **Offline-First IndexedDB (`Dexie.js`) & Idempotent Outbox Sync:** Instant `< 10ms` local UI reads and mutations backed by `PocketExpenseDB` (`Dexie.js`), deterministic client-generated 15-character PocketBase IDs (`generatePbId()`), an outbox queue (`pending | syncing | failed`), incremental `lastSyncCursor` delta pulls, and PocketBase Realtime SSE subscriptions.
- **Multi-Currency Recurring Subscriptions & Direct Debits:** Track `subscription`, `direct_debit`, `recurring_income`, and `installment` rules across `EUR`, `USD`, `GBP`, and `CHF` using deterministic integer exchange rates (`exchange_rate_micros` scaled by `1,000,000`), `weekly` / `monthly` / `quarterly` / `yearly` schedules, end-of-month `billing_day` clamping (e.g., 31st clamps cleanly to Feb 28/29), and optional `auto_post` execution.
- **Full Taxonomy & Flexible Budgeting:** Customize `account_types` (including net-worth inclusion toggles), `transaction_types` (`Spesa Fissa`, `Spesa Variabile`, `Necessità`, `Svago / Desideri`, `Rimborsabile`, `Lavoro / P.IVA`), parent/child `categories`, and multi-scope `budgets` (`single_category`, `multi_category`, `expense_type`, `weekly`/`monthly`/`quarterly`/`yearly`/`custom_range`, and unused budget `rollover_unused`).
- **Adaptive Apple Liquid Glass × Revolut UI:** Purpose-built ergonomics for **iPhone** (`< 768px`, floating bottom glass bar, bottom sheets, custom `TactileKeypad`), **iPad** (`768px – 1199px`, collapsible `NavigationSplitView` sidebar and Split View support), and **Mac** (`>= 1200px`, persistent `240px` sidebar, 12-column bento grid, and keyboard-first workflows).

> [!WARNING]
> **Zero-Knowledge Encryption & Password Recovery:** Sensitive financial amounts, notes, account/category/budget names, recurring rule names, and receipt files are encrypted client-side using a key derived from your password. **The PocketBase server and its administrator never receive your encryption key or plaintext amounts.** If you forget your password without having exported your **Recovery Key (`PKEX-...`)** from the *Sicurezza & Crittografia E2EE* modal, previously encrypted records cannot be decrypted or recovered.

---

## System Architecture

```mermaid
flowchart LR
    Client["Browser / Standalone PWA (Vue 3 + Dexie.js + WebCrypto AES-GCM)"]
    Proxy["Reverse Proxy (Caddy / Traefik / Cloudflare Tunnel)"]
    PB["PocketBase Container :8090 (pb_public + pb_hooks + pb_migrations)"]
    Data[("Persistent Volume /pb/pb_data (SQLite DB + Encrypted Receipts)")]

    Client <-- "HTTPS (REST API + Realtime SSE)" --> Proxy
    Proxy --> PB
    PB --> Data
```

---

## Quick Start (Docker Compose)

### 1. Build and Start the Container

```bash
git clone <your-repository-url> PocketExpense
cd PocketExpense
docker compose up -d --build
```

By default, [`docker-compose.yml`](docker-compose.yml) exposes PocketBase on `127.0.0.1:8090` and mounts `./pb_data:/pb/pb_data` for persistent SQLite storage and encrypted receipt uploads.

### 2. Verify Health

```bash
docker compose ps
curl -fsS http://127.0.0.1:8090/api/health
```

### 3. First-Run Setup

1. **Create your PocketExpense account:** Open `http://localhost:8090` in your browser and register your user account. PocketBase automatically seeds default Italian account types, transaction types, categories, and a default `Conto Principale` (`EUR`).
2. **Export your Recovery Key:** Open **Sicurezza Vault E2EE** (`ShieldCheck` icon in the sidebar or mobile settings sheet) and save/download your `PKEX-...` Recovery Key in a password manager.
3. **Create the PocketBase Superuser:** Open `http://localhost:8090/_/` to initialize the PocketBase Superuser admin account (for server backups, logs, and schema inspection).
4. **Lock down public signups (recommended for private instances):** Once your user account is created, set `DISABLE_SIGNUP=true` in your `.env` file or [`docker-compose.yml`](docker-compose.yml) and recreate the container:

```bash
DISABLE_SIGNUP=true docker compose up -d
```

> [!IMPORTANT]
> **HTTPS Requirement for Mobile & Remote Access:** Modern browsers only enable `window.crypto.subtle` (Web Crypto API) and Service Workers inside **Secure Contexts** (`https://` or `http://localhost` / `http://127.0.0.1`). Local evaluation works at `http://localhost:8090`, but installing the PWA or unlocking the E2EE vault from an iPhone, iPad, or remote Mac strictly requires **HTTPS** via a reverse proxy. See [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) for Caddy, Traefik, and Cloudflare Tunnel configs.

---

## Keyboard Shortcuts & Multi-Device PWA Guide

### Desktop & iPadOS Keyboard Shortcuts

Global shortcuts are handled by [`useKeyboardShortcuts.ts`](frontend/src/composables/useKeyboardShortcuts.ts) and [`CurrencyInput.vue`](frontend/src/components/ui/CurrencyInput.vue):

| Shortcut / Input | Context | Action |
| :--- | :--- | :--- |
| **`N`** | Anywhere (outside text inputs) | Opens **Nuova transazione rapida** modal focused on the amount input |
| **`⌘K`** / **`Ctrl+K`** | Anywhere (when authenticated) | Toggles **Command Palette** & instant transaction search |
| **`/`** | Anywhere (outside text inputs) | Opens **Command Palette** |
| **`Esc`** | Any open modal, sheet, or dropdown | Closes all open modals/sheets or dismisses `GlassSelect` |
| **`Enter`** | Quick transaction & entity forms | Submits form immediately |
| **`12,50 + 4` / `(25 - 5) / 2`** | Desktop `CurrencyInput` amount field | Evaluates inline math directly into integer cents (e.g., `= 16,50 €`) |
| **`ArrowUp` / `ArrowDown` / `Home` / `End`** | `GlassSelect` dropdowns | Keyboard navigation across custom Liquid Glass select options |

### Installing as a Native-Style PWA

- **iPhone & iPad (Safari):** Open your HTTPS PocketExpense URL in Safari, tap **Condividi** (Share), and choose **Aggiungi alla schermata Home** (*Add to Home Screen*). The app launches in `standalone` mode (`#0B0D10` dark canvas, full `safe-area-inset` support, and custom `TactileKeypad` for one-handed entry).
- **Mac (Safari / Chrome / Edge):**
  - **Safari:** Choose **File → Aggiungi al Dock…** (*Add to Dock*).
  - **Chrome / Edge:** Click the **Install PocketExpense** icon in the address bar.

---

## Documentation Index

| Document | Audience | Contents |
| :--- | :--- | :--- |
| [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) | Self-Hosters & Ops | Reverse proxies (Caddy, Traefik, Cloudflare Tunnel), env vars, hardening, S3/B2 backups, upgrades |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Developers & Maintainers | Repository map, integer-cent math, E2EE field boundary, Dexie/Outbox sync lifecycle, PocketBase schema |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | Contributors & AI Agents | Engineering rules, file-size budgets, hybrid dev workflow, migrations, `./scripts/clean-dev.sh`, QA checklist |
| [`AGENTS.md`](AGENTS.md) | AI Coding Agents | Authoritative system contract, security constraints, and definition of done |
