# Production Self-Hosting & Backup Guide

This guide covers deploying **PocketExpense** in production behind an HTTPS reverse proxy, hardening the single-container runtime, configuring automated backups, and performing stateless upgrades.

---

## 1. Mandatory HTTPS Requirement

> [!IMPORTANT]
> **HTTPS is strictly required for mobile & remote usage.** Both the **Web Crypto API** (`window.crypto.subtle` for `PBKDF2` key derivation and `AES-GCM 256-bit` encryption) and **Service Workers** (`vite-plugin-pwa` / Workbox offline caching) are disabled by browsers outside Secure Contexts. Only `https://` origins and local loopback addresses (`http://localhost`, `http://127.0.0.1`) qualify as Secure Contexts.

By design, [`docker-compose.yml`](../docker-compose.yml) binds container port `8090` strictly to loopback (`127.0.0.1:8090:8090`) so PocketBase never listens unencrypted on a public network interface.

---

## 2. Reverse Proxy Configurations

All proxy configurations below assume PocketExpense is running on the same host via `docker compose up -d --build` (reachable at `127.0.0.1:8090`), and use `expense.example.com` as a placeholder domain.

### Option A: Caddy (Automatic TLS + SSE Support)

Caddy provisions and renews Let's Encrypt certificates automatically. Notice `flush_interval -1` for PocketBase's Realtime Server-Sent Events (`/api/realtime`) and IP restriction on `/_/` (PocketBase Admin UI):

```caddyfile
expense.example.com {
    encode zstd gzip

    # Optional: Restrict PocketBase Admin UI (/_/) to localhost, LAN, or Tailscale CIDR
    @admin {
        path /_ /_/*
        not remote_ip 127.0.0.1 ::1 100.64.0.0/10 192.168.0.0/16 10.0.0.0/8
    }
    respond @admin 403

    reverse_proxy 127.0.0.1:8090 {
        flush_interval -1
    }
}
```

### Option B: Traefik (Docker Labels Override)

Create a `docker-compose.override.yml` alongside [`docker-compose.yml`](../docker-compose.yml) to attach PocketExpense to an existing external Traefik network (`proxy`) and remove the host port binding if Traefik communicates directly over the Docker network:

```yaml
services:
  pocketexpense:
    ports: []
    networks:
      - proxy
    labels:
      - "traefik.enable=true"
      - "traefik.http.routers.pocketexpense.rule=Host(`expense.example.com`)"
      - "traefik.http.routers.pocketexpense.entrypoints=websecure"
      - "traefik.http.routers.pocketexpense.tls.certresolver=letsencrypt"
      - "traefik.http.services.pocketexpense.loadbalancer.server.port=8090"

      # Restrict PocketBase Admin UI (/_/) to internal/VPN IP ranges
      - "traefik.http.routers.pocketexpense-admin.rule=Host(`expense.example.com`) && PathPrefix(`/_/`)"
      - "traefik.http.routers.pocketexpense-admin.entrypoints=websecure"
      - "traefik.http.routers.pocketexpense-admin.tls.certresolver=letsencrypt"
      - "traefik.http.routers.pocketexpense-admin.middlewares=pb-admin-allowlist"
      - "traefik.http.middlewares.pb-admin-allowlist.ipallowlist.sourcerange=127.0.0.1/32,100.64.0.0/10,192.168.0.0/16,10.0.0.0/8"

networks:
  proxy:
    external: true
```

### Option C: Cloudflare Tunnel (`cloudflared`)

Cloudflare Tunnel exposes PocketExpense over HTTPS without opening inbound firewall ports (`80`/`443`).

1. Configure your tunnel ingress (`/etc/cloudflared/config.yml`):

```yaml
tunnel: <YOUR-TUNNEL-UUID>
credentials-file: /etc/cloudflared/<YOUR-TUNNEL-UUID>.json

ingress:
  - hostname: expense.example.com
    service: http://127.0.0.1:8090
  - service: http_status:404
```

2. In the **Cloudflare Zero Trust** dashboard, create an **Access Application** protecting `expense.example.com/_*` (e.g., email OTP or SSO policy) so the PocketBase Admin UI (`/_/`) is never publicly accessible without Zero-Trust authentication.

---

## 3. Environment Variables, Build Arguments & Hardening

### Configuration Reference

| Name | Scope | Default | Description |
| :--- | :--- | :--- | :--- |
| `DISABLE_SIGNUP` | Runtime env (`docker-compose.yml`) | `false` | When `true`, [`securityMiddleware.js`](../pb_hooks/modules/securityMiddleware.js) rejects unauthenticated or non-superuser user creation (`POST /api/collections/users/records`) with HTTP `403`. |
| `PB_VERSION` | Docker build arg (`Dockerfile`) | `0.25.9` | PocketBase Linux release version downloaded during Stage 2 image build. |
| `TARGETARCH` | Docker build arg (`Dockerfile`) | `amd64` | Target CPU architecture (`amd64` or `arm64`). Set automatically by Docker Buildx. |
| `DOCKER_BUILD` | Docker build env (`Dockerfile`) | `true` | Directs [`vite.config.ts`](../frontend/vite.config.ts) to emit the compiled PWA to `dist/` instead of `../pb_public`. |
| `VITE_PB_URL` | Frontend build-time env | `window.location.origin` | Optional override for [`pocketbase.ts`](../frontend/src/services/pocketbase.ts). Leave unset for single-container deployments where frontend and API share the same origin. |

### Container & Runtime Hardening

1. **Non-Root Execution:** [`Dockerfile`](../Dockerfile) creates a dedicated `pocketbase` system user and group (`UID 1000`, `GID 1000`) and runs the binary with `USER pocketbase`.
2. **Strict Volume Permissions:** `/pb/pb_data` is created with `chmod 700` at build time and re-enforced on every container boot via `onBootstrap` in [`pb_hooks/main.pb.js`](../pb_hooks/main.pb.js). On the host, ensure `./pb_data` is owned by UID `1000`:

   ```bash
   mkdir -p ./pb_data
   sudo chown -R 1000:1000 ./pb_data
   chmod 700 ./pb_data
   ```

3. **Security HTTP Headers:** [`securityMiddleware.js`](../pb_hooks/modules/securityMiddleware.js) injects strict headers on every response via `routerUse`:
   - `X-Content-Type-Options: nosniff`
   - `Referrer-Policy: no-referrer`
   - `X-Frame-Options: SAMEORIGIN`
   - `Permissions-Policy: camera=(), microphone=(), geolocation=()`
   - `Content-Security-Policy` tailored separately for the Vue PWA (`script-src 'self'`, `worker-src 'self' blob:`, `object-src 'none'`) and PocketBase Admin UI (`/_/`).
4. **Admin UI (`/_/`) Isolation:** For maximum security, restrict `/_/` to your **Tailscale / NetBird / WireGuard** overlay IP range (`100.64.0.0/10`) or bind `127.0.0.1:8090` and access `/_/` via an SSH tunnel (`ssh -N -L 8090:127.0.0.1:8090 user@server`).
5. **Disable Self-Registration After Onboarding:** Once you register your user account(s), add `DISABLE_SIGNUP=true` to a `.env` file next to [`docker-compose.yml`](../docker-compose.yml) and run `docker compose up -d`.

---

## 4. Persistence, Automated Backups & Disaster Recovery

### Volume Anatomy (`./pb_data`)

All mutable server state resides inside `./pb_data`, mounted at `/pb/pb_data`:

- `data.db` (+ `-wal` / `-shm`): Embedded SQLite database storing users (`crypto_salt`, `e2ee_verifier`), encrypted payloads, and collection metadata.
- `auxiliary.db`: PocketBase request logs.
- `storage/`: Uploaded protected receipt files (`PKE2EE01` AES-GCM encrypted blobs).
- `backups/`: Local `.zip` snapshots created by PocketBase's backup engine.

### Configuring Automated S3 / Backblaze B2 / R2 Backups

PocketBase includes native hot-backup support (using SQLite online backup APIs so writes never corrupt snapshots):

1. Open `https://your-domain/_/` (or via SSH tunnel `http://127.0.0.1:8090/_/`).
2. Navigate to **Settings → Backups**.
3. Enable **Auto backups** and set a cron expression (e.g., `0 3 * * *` for 03:00 AM daily) and retention count (e.g., `14`).
4. Toggle **Use S3 storage** and provide your **Backblaze B2**, **Cloudflare R2**, or **AWS S3** bucket endpoint, bucket name, access key, and secret key.
5. Click **Test S3 connection** and **Create backup** to verify a snapshot uploads cleanly.

> [!WARNING]
> **Encrypt Backups vs. Zero-Knowledge Recovery:** While all sensitive financial fields and receipt blobs inside `data.db` and `storage/` are already protected by client-side `AES-GCM` encryption, email addresses and non-sensitive timestamps remain readable in SQLite. Configure bucket-level encryption on your S3/B2 provider and always store your client-side **Recovery Key (`PKEX-...`)** offline in a password manager.

### Stateless Upgrades

Because `/pb/pb_public`, `/pb/pb_hooks`, and `/pb/pb_migrations` are baked immutably into the container image and `/pb/pb_data` is volume-mounted, upgrading is non-destructive:

```bash
git pull --ff-only
docker compose up -d --build
docker compose logs -f --tail=50
```

PocketBase runs any new migrations in [`pb_migrations/`](../pb_migrations) automatically on startup before serving HTTP requests.

### Disaster Recovery (Restoring from Backup)

1. Stop the running container so SQLite locks are released cleanly:

   ```bash
   docker compose down
   ```

2. Replace `./pb_data` contents with the extracted contents of your PocketBase backup `.zip` archive (or restore directly via PocketBase Admin UI **Settings → Backups → Restore** before signing back in).
3. Verify ownership and permissions:

   ```bash
   sudo chown -R 1000:1000 ./pb_data
   chmod 700 ./pb_data
   ```

4. Start the container and verify health:

   ```bash
   docker compose up -d
   curl -fsS http://127.0.0.1:8090/api/health
   ```

---

## Related Documentation

- [README](../README.md) — Overview, Quick Start, and Keyboard Shortcuts
- [System Architecture](ARCHITECTURE.md) — Repository map, E2EE boundary, and sync lifecycle
- [Contributing Guide](../CONTRIBUTING.md) — Development workflow and verification checklist
