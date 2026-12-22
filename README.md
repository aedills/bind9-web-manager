# Bind9 Web Management

Panel manajemen berbasis web untuk mengelola server DNS **BIND9** secara lengkap melalui Docker Compose. Mendukung **Split-Horizon DNS** (`internal` dan `external`), sinkronisasi reverse DNS (`PTR`) otomatis, editor konfigurasi `named.conf*` dengan validasi sintaks dan *auto-rollback*, serta kontrol service via `rndc`.

---

## Fitur Utama

- **Manajemen DNS Records (Split-Horizon)**
  - Kelola record `A`, `AAAA`, `CNAME`, `MX`, `NS`, `TXT`, dan `SRV` untuk view **Internal** dan **External**.
  - Proteksi otomatis untuk record `SOA` agar tidak terhapus atau teredit secara tidak sengaja.
  - Pencarian (*debounced*), filter berdasarkan tipe record, dan pagination.
- **Sinkronisasi PTR & Serial SOA Otomatis**
  - Record `PTR` pada reverse zone otomatis ditambah, diperbarui, atau dihapus saat record `A` berubah.
  - Serial `SOA` otomatis diperbarui dengan format `YYYYMMDDSS` mengikuti variabel `TZ` (default `UTC`).
- **Editor File Konfigurasi BIND9**
  - Edit `named.conf`, `named.conf.options`, `named.conf.local`, `named.conf.view`, dan `named.conf.default-zones` langsung dari web.
  - Validasi otomatis menggunakan `named-checkconf` saat menyimpan; jika sintaks salah, perubahan otomatis di-**rollback** dan backup disimpan sebelum penulisan.
  - File `rndc.key` bersifat *read-only* dengan nilai secret otomatis disamarkan (`********`).
- **Service Control (`rndc` & Validasi Zona)**
  - Monitoring status live `rndc status`.
  - Eksekusi `rndc reload`, `rndc reconfig`, `rndc flush`, `named-checkconf`, serta `named-checkzone` untuk forward & reverse zone.
- **Siap Production**
  - Autentikasi berbasis JWT (`Flask-JWT-Extended`).
  - Nginx pada container `web-ui` otomatis mem-proxy seluruh request `/api/` ke container `api`.

---

## Arsitektur & Struktur Projek

```text
[ Browser ] ---> [ web-ui (Nginx + React :8085) ] ---> [ api (Flask + bind9-utils :8084) ] ---> [ bind9 (ISC BIND 9.18) ]
                                                                     \                              /
                                                                      +--- Shared Bind Mounts -----+
                                                                           (/etc/bind & /data/bind)
```

```text
bind9-web-manajement/
├── docker-compose.yaml       # Orkestrasi bind9, api, dan web-ui
├── .env.example              # Template variabel environment
├── bind/                     # Konfigurasi & zona default (contoh.com)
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
├── api/                      # Backend Flask + dnspython + bind9-utils
└── web-ui/                   # Frontend React + Vite + Tailwind CSS + Nginx
```

---

## Quick Start

1. **Clone repository**
   ```bash
   git clone <url-repository-anda>
   cd bind9-web-manajement
   ```

2. **Buat file `.env` dari template**
   ```bash
   cp .env.example .env
   ```
   Sesuaikan minimal `DOMAIN_NAME`, `JWT_SECRET_KEY`, `ADMIN_USERNAME`, dan `ADMIN_PASSWORD`.

3. **Build dan jalankan container**
   ```bash
   docker compose up -d --build
   ```

4. **Akses Web UI**
   - Buka `http://localhost:8085`
   - Login menggunakan kredensial pada `.env` (default: `admin` / `admin123`).

---

## Konfigurasi Environment (`.env`)

| Variabel | Default | Keterangan |
| :--- | :--- | :--- |
| `DOMAIN_NAME` | `contoh.com` | Domain utama yang dikelola |
| `TZ` | `UTC` | Zona waktu untuk serial `SOA` dan container |
| `NAMED_CONF_FILE` | `./bind/named.conf` | Path host file `named.conf` |
| `NAMED_CONF_OPTIONS_FILE` | `./bind/named.conf.options` | Path host file `named.conf.options` |
| `NAMED_CONF_LOCAL_FILE` | `./bind/named.conf.local` | Path host file `named.conf.local` |
| `NAMED_CONF_VIEW_FILE` | `./bind/named.conf.view` | Path host file `named.conf.view` |
| `NAMED_CONF_DEFAULT_ZONES_FILE` | `./bind/named.conf.default-zones` | Path host file `named.conf.default-zones` |
| `RNDC_KEY_FILE` | `./bind/rndc.key` | Path host file `rndc.key` (di-mount read-only) |
| `INTERNAL_ZONE_FILE` | `./bind/zones/db.contoh.com.internal` | Path host file zona forward internal |
| `EXTERNAL_ZONE_FILE` | `./bind/zones/db.contoh.com.external` | Path host file zona forward external |
| `INTERNAL_PTR_FILE` | `./bind/zones/db.ptr.internal` | Path host file reverse zone internal |
| `EXTERNAL_PTR_FILE` | `./bind/zones/db.ptr.external` | Path host file reverse zone external |
| `INTERNAL_REVERSE_ORIGIN` | `12.0.10.in-addr.arpa.` | Origin reverse zone internal |
| `EXTERNAL_REVERSE_ORIGIN` | `113.0.203.in-addr.arpa.` | Origin reverse zone external |
| `RNDC_HOST` | `host.docker.internal` | Host tujuan perintah `rndc` |
| `RNDC_PORT` | `953` | Port `rndc` |
| `AUTO_RELOAD_ON_CHANGE` | `true` | Otomatis `rndc reload` saat record disimpan |
| `JWT_SECRET_KEY` | `change-me-in-production` | Secret key untuk token JWT |
| `ADMIN_USERNAME` | `admin` | Username login admin |
| `ADMIN_PASSWORD` | `admin123` | Password login admin |

---

## Catatan Deployment Production (Linux)

1. **Mapping File Host Linux**: Setiap file konfigurasi dan zona di-mount secara individual (1-per-1). Pada server production, arahkan variabel `*_FILE` di `.env` ke lokasi file BIND9 Anda (misalnya `/etc/bind/named.conf`, `/etc/bind/zones/...`).
2. **Split-Horizon & `network_mode: host`**: Service `bind9` menggunakan `network_mode: host` agar BIND9 menerima IP asli klien tanpa NAT Docker, sehingga ACL `view` (`internal` vs `external`) bekerja akurat.
3. **Konflik Port 53 (`systemd-resolved`)**: Pada Ubuntu/Debian, nonaktifkan stub listener jika port `53` sudah terpakai:
   ```bash
   sudo sed -i 's/^#\?DNSStubListener=.*/DNSStubListener=no/' /etc/systemd/resolved.conf
   sudo systemctl restart systemd-resolved
   ```
4. **Keamanan Sebelum Production**:
   - Ganti `JWT_SECRET_KEY` dan `ADMIN_PASSWORD` dengan nilai yang kuat.
   - Generate ulang `rndc.key` baru menggunakan `rndc-confgen -a` (jangan gunakan key bawaan repository di server publik).
   - Batasi akses port `8085` (dan `8084`) menggunakan firewall atau reverse proxy HTTPS.

---

## Ringkasan API Endpoints

Semua endpoint selain `/api/auth/login` memerlukan header `Authorization: Bearer <token>`.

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
