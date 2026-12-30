# Bind9 Web Management

A web-based management panel for **BIND9** DNS servers packaged with Docker Compose. Supports **3 deployment roles** (`master`, `slave-internal`, `slave-external`) configured via `.env`, **Split-Horizon DNS** with **TSIG-authenticated** zone transfers, automatic reverse DNS (`PTR`) synchronization, a `named.conf*` configuration editor with syntax validation and automatic rollback, and live service control via `rndc`.

---

## Key Features

- **Multi-Role Deployment (`BIND_ROLE`)**
  - `master`: Full Split-Horizon management (`internal` & `external` views), full CRUD for DNS records, TSIG-authenticated `allow-transfer`, and `also-notify` to slaves.
  - `slave-internal`: Read-only `internal` view synced from master via `internal-key`, with `allow-query` restricted to `INTERNAL_NETS` and one-click `rndc retransfer` / `refresh`.
  - `slave-external`: Read-only `external` view synced from master via `external-key`, with recursion disabled and one-click `rndc retransfer` / `refresh`.
- **Hybrid Config & Zone Generator (*Generate-Once*)**
  - On first startup, `bind-init` automatically generates all BIND9 files (`rndc.key`, `tsig.key`, `named.conf`, `named.conf.options`, `named.conf.local`, `named.conf.view`, `named.conf.default-zones`) inside `CONF_DIR` from `.env` if they are missing or empty.
  - On `master` nodes, `bind-init` also automatically creates initial zone files (`db.<DOMAIN_NAME>.internal`, `db.<DOMAIN_NAME>.external`, `db.ptr.internal`, `db.ptr.external`) inside `ZONES_DIR` if they do not exist yet.
  - Existing files are never overwritten on subsequent restarts, preserving manual edits made in the Config Editor and existing DNS records.
  - Supports explicit regeneration via `FORCE_REGENERATE_CONFIG=true` or the **Regenerate from ENV** button in the Web UI (with automatic backup and rollback).
- **DNS Record Management & Automatic PTR / SOA**
  - Manage `A`, `AAAA`, `CNAME`, `MX`, `NS`, `TXT`, and `SRV` records with built-in `SOA` protection.
  - Reverse `PTR` records are automatically synced whenever `A` records change, and `SOA` serials auto-increment in `YYYYMMDDSS` format using `TZ` (default `UTC`).
  - Slave servers automatically enforce read-only access in both the API (`403`) and Web UI, using `masterfile-format text;` on disk so transferred records remain readable.
- **Server Settings UI (Global, Internal & External)**
  - Manage DNS forwarders (with Cloudflare/Google/Quad9 presets and `first`/`only` mode), recursion policy, DNSSEC validation, `minimal-responses`, `max-cache-size`, `allow-query`, `listen-on`, and `acl "internal-nets"` through a 3-tab UI without editing raw config files.
- **Domain Filter & Ad Blocker (BIND9 RPZ)**
  - **Custom Blocklist (`rpz.custom`)**: Block single or bulk domains (including `*.subdomains`) with a configurable default action (`NXDOMAIN`, `Redirect to IP`, or `Redirect to Domain`) and per-domain overrides.
  - **Ad Blocker (`rpz.ads`)**: Built-in ad/tracker blocklist feeds (Peter Lowe, OISD Small, StevenBlack) plus custom feed URL support with one-click sync.
  - **Whitelist (`rpz.allow`)**: `rpz-passthru` exceptions that bypass both custom blocks and adblock lists.
  - Automatically applies to the internal resolver and syncs from `master` to `slave-internal` via TSIG `internal-key` (never active on `external`).
- **BIND9 Configuration Editor**
  - Edit `named.conf`, `named.conf.options`, `named.conf.local`, `named.conf.view`, and `named.conf.default-zones` directly from the web UI.
  - Automatic `named-checkconf` validation on save with pre-write backups and automatic rollback on syntax errors.
  - `rndc.key` and `tsig.key` are read-only with secret values masked (`********`).
- **Service Control (`rndc` & Zone Validation)**
  - Live `rndc status` monitoring and node role summary.
  - One-click `rndc reload`, `rndc reconfig`, `rndc flush`, `rndc retransfer`, `rndc refresh`, `named-checkconf`, and `named-checkzone`.
- **Production-Ready Architecture**
  - JWT authentication (`Flask-JWT-Extended`).
  - Integrated Nginx reverse proxy in `web-ui` forwarding `/api/` to the `api` container.

---

## Architecture & Project Structure

```text
                       [ bind-init (one-shot config generator) ]
                                           |
                                           v
[ Browser ] ---> [ web-ui (Nginx :8085) ] ---> [ api (Flask + bind9-utils :8084) ] ---> [ bind9 (ISC BIND 9.18, host net) ]
                                                                 \                              /
                                                                  +--- Shared Bind Mounts -----+
                                                                       (/etc/bind & /data/bind)
```

```text
bind9-web-manajement/
├── docker-compose.yaml       # Orchestration for bind-init, bind9, api, and web-ui
├── .env.example              # Environment variable template
├── api/                      # Flask backend + dnspython + bind9-utils
├── web-ui/                   # React + Vite + Tailwind CSS + Nginx frontend
└── bind/                     # Auto-generated on first run (gitignored: conf/ and zones/)
```

---

## Quick Start

1. **Clone the repository**
   ```bash
   git clone <your-repository-url>
   cd bind9-web-manajement
   ```

2. **Create `.env` from the template**
   ```bash
   cp .env.example .env
   ```
   Configure `BIND_ROLE`, `DOMAIN_NAME`, server IPs, TSIG secrets, `JWT_SECRET_KEY`, and admin credentials.

3. **Build and start the stack**
   ```bash
   docker compose up -d --build
   ```

4. **Open the Web UI**
   - Visit `http://localhost:8085`
   - Sign in using the credentials configured in `.env` (default: `admin` / `admin123`).

---

## Role Setup Examples (`.env`)

### 1. Master Server
```env
BIND_ROLE=master
DOMAIN_NAME=contoh.com
SLAVE_INTERNAL_IP=10.0.12.11
SLAVE_EXTERNAL_IP=203.0.113.11
INTERNAL_NETS=127.0.0.0/8,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16
TSIG_INTERNAL_SECRET=<shared-internal-hmac-sha256-secret>
TSIG_EXTERNAL_SECRET=<shared-external-hmac-sha256-secret>
```

### 2. Slave Internal Server
```env
BIND_ROLE=slave-internal
DOMAIN_NAME=contoh.com
MASTER_IP=10.0.12.10
INTERNAL_NETS=127.0.0.0/8,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16
TSIG_INTERNAL_SECRET=<same-internal-hmac-sha256-secret-as-master>
```

### 3. Slave External Server
```env
BIND_ROLE=slave-external
DOMAIN_NAME=contoh.com
MASTER_IP=10.0.12.10
TSIG_EXTERNAL_SECRET=<same-external-hmac-sha256-secret-as-master>
```

*(Note: When switching an existing node to a different role, either clear the old `bind/named.conf*` files before starting or trigger **Regenerate from ENV** in the Config Files tab / set `FORCE_REGENERATE_CONFIG=true` once.)*

---

## Environment Variables (`.env`)

| Variable | Default | Description |
| :--- | :--- | :--- |
| `BIND_ROLE` | `master` | Server role: `master`, `slave-internal`, or `slave-external` |
| `DOMAIN_NAME` | `contoh.com` | Primary managed domain (zone files are named `db.<DOMAIN_NAME>.*`) |
| `CONF_DIR` | `./bind/conf` | Host directory where `named.conf*`, `rndc.key`, and `tsig.key` are stored |
| `ZONES_DIR` | `./bind/zones` | Host directory where all forward and reverse zone files are stored |
| `TZ` | `UTC` | Timezone for `SOA` serial dates and containers |
| `MASTER_IP` | *(empty)* | Master DNS IP used by slave nodes for AXFR/IXFR |
| `SLAVE_INTERNAL_IP` | *(empty)* | Internal slave IP for master `also-notify` |
| `SLAVE_EXTERNAL_IP` | *(empty)* | External slave IP for master `also-notify` |
| `INTERNAL_NETS` | `127.0.0.0/8,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16` | Comma-separated CIDR subnets routed to the `internal` view |
| `RNDC_SECRET` | *(dev placeholder)* | Base64 HMAC-SHA256 secret written to `rndc.key` |
| `TSIG_INTERNAL_KEY_NAME` | `internal-key` | TSIG key name for internal zone transfers |
| `TSIG_INTERNAL_SECRET` | *(dev placeholder)* | Base64 HMAC-SHA256 secret for internal transfers |
| `TSIG_EXTERNAL_KEY_NAME` | `external-key` | TSIG key name for external zone transfers |
| `TSIG_EXTERNAL_SECRET` | *(dev placeholder)* | Base64 HMAC-SHA256 secret for external transfers |
| `AUTO_GENERATE_CONFIG` | `true` | Generate missing/empty BIND9 config files on startup |
| `FORCE_REGENERATE_CONFIG` | `false` | Force overwrite of generated config files on startup |
| `INTERNAL_REVERSE_ORIGIN` | `12.0.10.in-addr.arpa.` | Internal reverse zone origin |
| `EXTERNAL_REVERSE_ORIGIN` | `113.0.203.in-addr.arpa.` | External reverse zone origin |
| `RNDC_HOST` | `host.docker.internal` | Target host for `rndc` commands |
| `RNDC_PORT` | `953` | Target port for `rndc` |
| `AUTO_RELOAD_ON_CHANGE` | `true` | Automatically run `rndc reload` after zone updates |
| `JWT_SECRET_KEY` | `change-me-in-production` | Secret key used to sign JWT tokens |
| `ADMIN_USERNAME` | `admin` | Admin login username |
| `ADMIN_PASSWORD` | `admin123` | Admin login password |

---

## Production Deployment Notes (Linux)

1. **Directory Mounting (`CONF_DIR` & `ZONES_DIR`)**: All configuration files live under `CONF_DIR` (mounted to `/etc/bind`) and all zone files live under `ZONES_DIR` (mounted to `/data/bind`). On a Linux server, point them to your preferred host paths (for example `/etc/bind` and `/var/lib/bind`) or leave the defaults (`./bind/conf` and `./bind/zones`) to have `bind-init` generate everything automatically on first startup.
2. **Split-Horizon & `network_mode: host`**: The `bind9` service uses `network_mode: host` so BIND9 sees real client source IPs without Docker NAT, allowing `internal` and `external` ACL views to match accurately.
3. **Port 53 Conflict (`systemd-resolved`)**: On Ubuntu/Debian, disable the local stub listener if port `53` is already in use:
   ```bash
   sudo sed -i 's/^#\?DNSStubListener=.*/DNSStubListener=no/' /etc/systemd/resolved.conf
   sudo systemctl restart systemd-resolved
   ```
4. **Security Hardening**:
   - Replace `JWT_SECRET_KEY` and `ADMIN_PASSWORD` with strong values.
   - Generate new production `rndc.key` (`rndc-confgen -a`) and TSIG secrets (`tsig-keygen -a hmac-sha256 internal-key` / `external-key`). Do not use the default repository keys in production.
   - Restrict access to ports `8085` (and `8084`) with a firewall or an HTTPS reverse proxy.

---

## API Endpoints

All endpoints except `/api/auth/login` require the `Authorization: Bearer <token>` header.

- **Auth**:
  - `POST /api/auth/login`
- **DNS Records** *(read-only on slave roles)*:
  - `GET /api/record/list?view=internal|external&q=...`
  - `POST /api/record/add`
  - `PUT /api/record/update`
  - `POST /api/record/delete`
- **Server Settings**:
  - `GET /api/settings`
  - `PUT /api/settings`
- **Domain Filter (RPZ)** *(master read/write, slave-internal read-only + retransfer)*:
  - `GET /api/rpz/status`
  - `PUT /api/rpz/settings`
  - `POST /api/rpz/custom` · `DELETE /api/rpz/custom`
  - `POST /api/rpz/whitelist` · `DELETE /api/rpz/whitelist`
  - `PUT /api/rpz/ads/feeds` · `POST /api/rpz/ads/sync`
  - `POST /api/rpz/retransfer`
- **Config Files**:
  - `GET /api/config/files`
  - `GET /api/config/file/<filename>`
  - `PUT /api/config/file/<filename>`
  - `POST /api/config/validate`
  - `POST /api/config/regenerate`
- **Service Control**:
  - `GET /api/service/info`
  - `GET /api/service/status`
  - `POST /api/service/reload`
  - `POST /api/service/reconfig`
  - `POST /api/service/flush`
  - `POST /api/service/retransfer`
  - `POST /api/service/refresh`
  - `POST /api/service/check-conf`
  - `POST /api/service/check-zone`
