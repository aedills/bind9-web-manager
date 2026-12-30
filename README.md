# Bind9 Web Management

A web-based management panel for **BIND9** DNS servers packaged with Docker Compose. Supports **dynamic multi-node clustering** (`primary`, `node-internal`, `node-external`) with **per-node unique HMAC-SHA256 TSIG keys**, zero-touch node registration via `CLUSTER_TOKEN`, **Split-Horizon DNS**, automatic reverse DNS (`PTR`) synchronization, a 3-tab **Server Settings** UI, **Domain Filter & Ad Blocker (BIND9 RPZ)**, a validated `named.conf*` editor with automatic rollback, and live service control via `rndc`.

---

## Key Features

- **Dynamic Multi-Node Cluster (`BIND_ROLE`)**
  - `primary`: Full Split-Horizon management (`internal` & `external` views), full CRUD for DNS records, dynamic **Cluster Nodes** management (`/nodes`), per-node unique 256-bit TSIG key provisioning/rotation/revocation, and live SOA serial sync monitoring (`In Sync`, `Out of Sync`, `Offline`).
  - `node-internal`: Read-only secondary internal node synced from primary via its unique TSIG key (including RPZ filter zones), with one-click `rndc retransfer` / `refresh`.
  - `node-external`: Read-only secondary external node synced from primary via its unique TSIG key, with recursion disabled and one-click `rndc retransfer` / `refresh`.
  - Zero-touch auto-registration: start any number of secondary nodes with `PRIMARY_API_URL` + a 64-character `CLUSTER_TOKEN`, and `bind-init` automatically registers the node, receives its unique TSIG key & zone metadata, and writes all BIND9 configs.
  - *(Legacy `master`, `slave-internal`, and `slave-external` values remain supported as aliases.)*
- **Hybrid Config & Zone Generator (*Generate-Once*)**
  - On first startup, `bind-init` automatically generates all BIND9 files (`rndc.key`, `tsig.key`, `named.conf`, `named.conf.options`, `named.conf.local`, `named.conf.view`, `named.conf.default-zones`) inside `CONF_DIR` if missing or empty.
  - On `primary` nodes, `bind-init` also creates initial zone files (`db.<DOMAIN_NAME>.internal`, `db.<DOMAIN_NAME>.external`, `db.ptr.internal`, `db.ptr.external`, `db.rpz.*`) inside `ZONES_DIR` if missing.
  - Existing files are never overwritten on subsequent restarts, preserving manual edits and DNS records.
- **DNS Record Management & Automatic PTR / SOA**
  - Manage `A`, `AAAA`, `CNAME`, `MX`, `NS`, `TXT`, and `SRV` records with built-in `SOA` protection, dynamic domain suffix input, live FQDN preview, and custom FQDN overwrite toggle.
  - Reverse `PTR` records are automatically synced whenever `A` records change, and `SOA` serials auto-increment in `YYYYMMDDSS` format using `TZ` (default `UTC`).
- **Server Settings UI (Global, Internal & External)**
  - Manage DNS forwarders (Cloudflare/Google/Quad9 presets, `first`/`only` mode), recursion, DNSSEC validation, `minimal-responses`, `max-cache-size`, `allow-query`, `listen-on`, and `acl "internal-nets"` through dedicated routes (`/settings/global`, `/settings/internal`, `/settings/external`).
- **Domain Filter & Ad Blocker (BIND9 RPZ)**
  - **Custom Blocklist (`rpz.custom`)**: Block single or bulk domains (with `*.subdomains`), configurable default block action (`NXDOMAIN`, `Redirect to IP`, or `Redirect to Domain`), and per-domain overrides.
  - **Ad Blocker (`rpz.ads`)**: Built-in ad/tracker feeds (Peter Lowe, OISD Small, StevenBlack) plus custom feed URL support and one-click sync.
  - **Whitelist (`rpz.allow`)**: `rpz-passthru` exceptions that bypass both custom blocklists and adblock lists.
  - Syncs automatically from `primary` to all registered `node-internal` instances via per-node TSIG keys (never active on `external`).
- **BIND9 Configuration Editor & Service Control**
  - Edit `named.conf*` directly from `/configs` with automatic `named-checkconf` validation, backups, rollback on syntax errors, and read-only masked `rndc.key` & `tsig.key`.
  - Live `rndc status`, `reload`, `reconfig`, `flush`, `retransfer`, `refresh`, `named-checkconf`, and `named-checkzone` from `/service`.
- **Modern Web UI & Security**
  - Sticky full-height sidebar with SVG icons, collapsible submenus, per-page URL routing (`react-router-dom`), SweetAlert2 notifications/confirmations, JWT authentication, and integrated Nginx `/api/` reverse proxy.

---

## Architecture & Project Structure

```text
                       [ bind-init (auto-register + config generator) ]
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
   Generate a 64-character `CLUSTER_TOKEN` (`openssl rand -hex 32`), `RNDC_SECRET` (`openssl rand -base64 32`), and set `DOMAIN_NAME`, `PRIMARY_IP`, `JWT_SECRET_KEY`, and admin credentials.

3. **Build and start the stack**
   ```bash
   docker compose up -d --build
   ```

4. **Open the Web UI**
   - Visit `http://localhost:8085`
   - Sign in using the credentials configured in `.env` (default: `admin` / `admin123`).

---

## Role Setup Examples (`.env`)

### 1. Primary Server
```env
BIND_ROLE=primary
DOMAIN_NAME=contoh.com
PRIMARY_IP=10.0.14.85
CONF_DIR=./bind/conf
ZONES_DIR=./bind/zones
TZ=UTC
INTERNAL_REVERSE_ORIGIN=12.0.10.in-addr.arpa.
EXTERNAL_REVERSE_ORIGIN=113.0.203.in-addr.arpa.
CLUSTER_TOKEN=<64-char-hex-token-from-openssl-rand-hex-32>
RNDC_SECRET=<base64-secret-from-openssl-rand-base64-32>
JWT_SECRET_KEY=<strong-jwt-secret>
ADMIN_USERNAME=admin
ADMIN_PASSWORD=<strong-password>
```

### 2. Secondary Node — Auto-Register (`node-internal` or `node-external`)
```env
BIND_ROLE=node-internal
NODE_NAME=ns2-internal
NODE_IP=10.0.14.86
PRIMARY_API_URL=http://10.0.14.85:8084
CLUSTER_TOKEN=<same-64-char-cluster-token-as-primary>
CONF_DIR=./bind/conf
ZONES_DIR=./bind/zones
TZ=UTC
RNDC_SECRET=<base64-secret>
JWT_SECRET_KEY=<strong-jwt-secret>
ADMIN_USERNAME=admin
ADMIN_PASSWORD=<strong-password>
```
*(For `node-external`, simply set `BIND_ROLE=node-external`, `NODE_NAME=ns2-external`, and its `NODE_IP`. On first startup, `bind-init` registers with Primary, receives its unique TSIG key and zone metadata, and writes all BIND9 configs automatically. You can also register nodes manually in the Primary UI under **Cluster Nodes** and copy the generated `.env` snippet.)*

---

## Environment Variables (`.env`)

| Variable | Default | Description |
| :--- | :--- | :--- |
| `BIND_ROLE` | `primary` | Server role: `primary`, `node-internal`, or `node-external` |
| `DOMAIN_NAME` | `contoh.com` | Primary managed domain (`db.<DOMAIN_NAME>.*`) |
| `CONF_DIR` | `./bind/conf` | Host directory for `named.conf*`, `rndc.key`, and `tsig.key` |
| `ZONES_DIR` | `./bind/zones` | Host directory for forward, reverse, RPZ zones, and cluster state |
| `TZ` | `UTC` | Timezone for `SOA` serial dates and containers |
| `PRIMARY_IP` | *(empty)* | Primary DNS IP address |
| `PRIMARY_API_URL` | *(empty)* | Primary API base URL used by secondary nodes for auto-registration |
| `NODE_NAME` | *(empty)* | Unique name for a secondary node (e.g. `ns2-internal`) |
| `NODE_IP` | *(empty)* | IP address of the secondary node |
| `CLUSTER_TOKEN` | *(empty)* | Shared 64-character token enabling `/api/nodes/register` (leave empty to disable auto-register) |
| `RNDC_SECRET` | *(dev placeholder)* | Base64 HMAC-SHA256 secret written to `rndc.key` |
| `TSIG_KEY_NAME` | *(empty)* | Optional TSIG key name for manual secondary node setup |
| `TSIG_SECRET` | *(empty)* | Optional base64 TSIG secret for manual secondary node setup |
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

1. **Directory Mounting (`CONF_DIR` & `ZONES_DIR`)**: Point `CONF_DIR` and `ZONES_DIR` to your preferred host paths (e.g. `/etc/bind` and `/var/lib/bind`) or leave the defaults (`./bind/conf` and `./bind/zones`) for automatic initialization on first run.
2. **Split-Horizon & `network_mode: host`**: The `bind9` service uses `network_mode: host` so BIND9 sees real client source IPs without Docker NAT, allowing `internal` and `external` ACL views to match accurately.
3. **Port 53 Conflict (`systemd-resolved`)**: On Ubuntu/Debian, disable the local stub listener if port `53` is already in use:
   ```bash
   sudo sed -i 's/^#\?DNSStubListener=.*/DNSStubListener=no/' /etc/systemd/resolved.conf
   sudo systemctl restart systemd-resolved
   ```
4. **Security Hardening**:
   - Generate strong `CLUSTER_TOKEN` (`openssl rand -hex 32`), `RNDC_SECRET` (`openssl rand -base64 32`), `JWT_SECRET_KEY`, and `ADMIN_PASSWORD`.
   - Restrict ports `953`, `8084`, and `8085` with a firewall (allow `8084` only from secondary nodes / management network if using auto-registration).

---

## API Endpoints

All endpoints except `/api/auth/login` and `/api/nodes/register` require `Authorization: Bearer <token>`.

- **Auth**: `POST /api/auth/login`
- **DNS Records** *(read-only on secondary nodes)*:
  - `GET /api/record/list?view=internal|external&q=...`
  - `POST /api/record/add` · `PUT /api/record/update` · `POST /api/record/delete`
- **Server Settings**:
  - `GET /api/settings` · `PUT /api/settings`
- **Domain Filter (RPZ)** *(primary read/write, internal node read-only + retransfer)*:
  - `GET /api/rpz/status` · `PUT /api/rpz/settings`
  - `POST /api/rpz/custom` · `DELETE /api/rpz/custom`
  - `POST /api/rpz/whitelist` · `DELETE /api/rpz/whitelist`
  - `PUT /api/rpz/ads/feeds` · `POST /api/rpz/ads/sync` · `POST /api/rpz/retransfer`
- **Cluster Nodes** *(primary-only; `/register` uses `X-Cluster-Token`)*:
  - `GET /api/nodes` · `POST /api/nodes` · `DELETE /api/nodes/<id>`
  - `GET /api/nodes/<id>/env` · `POST /api/nodes/<id>/rotate-key`
  - `GET /api/nodes/health` · `POST /api/nodes/register`
- **Config Files**:
  - `GET /api/config/files` · `GET /api/config/file/<filename>` · `PUT /api/config/file/<filename>`
  - `POST /api/config/validate` · `POST /api/config/regenerate`
- **Service Control**:
  - `GET /api/service/info` · `GET /api/service/status`
  - `POST /api/service/reload` · `POST /api/service/reconfig` · `POST /api/service/flush`
  - `POST /api/service/retransfer` · `POST /api/service/refresh`
  - `POST /api/service/check-conf` · `POST /api/service/check-zone`
