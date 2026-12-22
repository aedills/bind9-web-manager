# Bind9 Web Management

A web-based management panel for **BIND9** DNS servers packaged with Docker Compose. Supports **Split-Horizon DNS** (`internal` and `external` views), automatic reverse DNS (`PTR`) synchronization, a `named.conf*` configuration editor with syntax validation and automatic rollback, and live service control via `rndc`.

---

## Key Features

- **DNS Record Management (Split-Horizon)**
  - Manage `A`, `AAAA`, `CNAME`, `MX`, `NS`, `TXT`, and `SRV` records for both **Internal** and **External** views.
  - Built-in protection for `SOA` records to prevent accidental edits or deletion.
  - Debounced search, record type filtering, and pagination.
- **Automatic PTR & SOA Serial Synchronization**
  - Reverse `PTR` records are automatically added, updated, or removed whenever `A` records change.
  - `SOA` serial numbers are automatically incremented in `YYYYMMDDSS` format using the configured `TZ` (default `UTC`).
- **BIND9 Configuration Editor**
  - Edit `named.conf`, `named.conf.options`, `named.conf.local`, `named.conf.view`, and `named.conf.default-zones` directly from the web UI.
  - Automatic `named-checkconf` validation on save with pre-write backups and automatic rollback on syntax errors.
  - `rndc.key` is strictly read-only with its secret value masked (`********`).
- **Service Control (`rndc` & Zone Validation)**
  - Live `rndc status` monitoring.
  - One-click `rndc reload`, `rndc reconfig`, `rndc flush`, `named-checkconf`, and `named-checkzone` for forward and reverse zones.
- **Production-Ready Architecture**
  - JWT authentication (`Flask-JWT-Extended`).
  - Integrated Nginx reverse proxy in `web-ui` forwarding `/api/` to the `api` container.

---

## Architecture & Project Structure

```text
[ Browser ] ---> [ web-ui (Nginx + React :8085) ] ---> [ api (Flask + bind9-utils :8084) ] ---> [ bind9 (ISC BIND 9.18) ]
                                                                     \                              /
                                                                      +--- Shared Bind Mounts -----+
                                                                           (/etc/bind & /data/bind)
```

```text
bind9-web-manajement/
├── docker-compose.yaml       # Orchestration for bind9, api, and web-ui
├── .env.example              # Environment variable template
├── bind/                     # Default BIND9 configuration and zones (contoh.com)
│   ├── named.conf
│   ├── named.conf.default-zones
│   ├── named.conf.local
│   ├── named.conf.options
│   ├── named.conf.view
│   ├── rndc.key
│   └── zones/
│       ├── db.contoh.com.internal
│       ├── db.contoh.com.external
│       ├── db.ptr.internal
│       └── db.ptr.external
├── api/                      # Flask backend + dnspython + bind9-utils
└── web-ui/                   # React + Vite + Tailwind CSS + Nginx frontend
```

---

## Quick Start

1. **Clone the repository**
   ```bash
   git clone https://github.com/aedills/bind9-web-manager.git
   cd bind9-web-manajement
   ```

2. **Create `.env` from the template**
   ```bash
   cp .env.example .env
   ```
   Update at least `DOMAIN_NAME`, `JWT_SECRET_KEY`, `ADMIN_USERNAME`, and `ADMIN_PASSWORD`.

3. **Build and start the stack**
   ```bash
   docker compose up -d --build
   ```

4. **Open the Web UI**
   - Visit `http://localhost:8085`
   - Sign in using the credentials configured in `.env` (default: `admin` / `admin123`).

---

## Environment Variables (`.env`)

| Variable | Default | Description |
| :--- | :--- | :--- |
| `DOMAIN_NAME` | `contoh.com` | Primary managed domain |
| `TZ` | `UTC` | Timezone for `SOA` serial dates and containers |
| `NAMED_CONF_FILE` | `./bind/named.conf` | Host path to `named.conf` |
| `NAMED_CONF_OPTIONS_FILE` | `./bind/named.conf.options` | Host path to `named.conf.options` |
| `NAMED_CONF_LOCAL_FILE` | `./bind/named.conf.local` | Host path to `named.conf.local` |
| `NAMED_CONF_VIEW_FILE` | `./bind/named.conf.view` | Host path to `named.conf.view` |
| `NAMED_CONF_DEFAULT_ZONES_FILE` | `./bind/named.conf.default-zones` | Host path to `named.conf.default-zones` |
| `RNDC_KEY_FILE` | `./bind/rndc.key` | Host path to `rndc.key` (mounted read-only) |
| `INTERNAL_ZONE_FILE` | `./bind/zones/db.contoh.com.internal` | Host path to internal forward zone file |
| `EXTERNAL_ZONE_FILE` | `./bind/zones/db.contoh.com.external` | Host path to external forward zone file |
| `INTERNAL_PTR_FILE` | `./bind/zones/db.ptr.internal` | Host path to internal reverse zone file |
| `EXTERNAL_PTR_FILE` | `./bind/zones/db.ptr.external` | Host path to external reverse zone file |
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

1. **Individual File Mapping**: Every configuration and zone file is bind-mounted individually. On a Linux server, point the `*_FILE` variables in `.env` to your host paths (for example `/etc/bind/named.conf`, `/etc/bind/zones/...`).
2. **Split-Horizon & `network_mode: host`**: The `bind9` service uses `network_mode: host` so BIND9 sees real client source IPs without Docker NAT, allowing `internal` and `external` ACL views to match accurately.
3. **Port 53 Conflict (`systemd-resolved`)**: On Ubuntu/Debian, disable the local stub listener if port `53` is already in use:
   ```bash
   sudo sed -i 's/^#\?DNSStubListener=.*/DNSStubListener=no/' /etc/systemd/resolved.conf
   sudo systemctl restart systemd-resolved
   ```
4. **Security Hardening**:
   - Replace `JWT_SECRET_KEY` and `ADMIN_PASSWORD` with strong values.
   - Generate a new `rndc.key` using `rndc-confgen -a` (do not use the default repository key in production).
   - Restrict access to ports `8085` (and `8084`) with a firewall or an HTTPS reverse proxy.

---

## API Endpoints

All endpoints except `/api/auth/login` require the `Authorization: Bearer <token>` header.

- **Auth**: `POST /api/auth/login`
- **DNS Records**:
  - `GET /api/record/list?view=internal|external&q=...`
  - `POST /api/record/add`
  - `PUT /api/record/update`
  - `POST /api/record/delete`
- **Config Files**:
  - `GET /api/config/files`
  - `GET /api/config/file/<filename>`
  - `PUT /api/config/file/<filename>`
  - `POST /api/config/validate`
- **Service Control**:
  - `GET /api/service/status`
  - `POST /api/service/reload`
  - `POST /api/service/reconfig`
  - `POST /api/service/flush`
  - `POST /api/service/check-conf`
  - `POST /api/service/check-zone`
