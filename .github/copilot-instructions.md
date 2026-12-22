# Copilot instructions for bind_manager

This file gives focused, actionable guidance for AI coding agents working in this repository.

Summary
- **Architecture:** A small two-service app: a Flask API (in `api/`) that edits BIND-style zone files using dnspython, and a React + Vite frontend (in `web-ui/`). Services are composed with `docker-compose.yaml`.
- **Data model:** Zone data is file-backed (see `mock_data/`); `ZoneManager` reads/writes those zone files and also manages reverse (PTR) zones.

Key files to read first
- `docker-compose.yaml` — shows mounts, ports (API -> host:8084, web UI -> host:8085) and env var names used in runtime.
- `api/app.py` — Flask application factory; registers Blueprints (`/api/record`, `/api/auth`).
- `api/config.py` — environment-driven configuration (DB paths, reverse origins, JWT secret, admin credentials).
- `api/routes/records.py` — API surface used by the frontend. Adds `id` (md5) per record for frontend use.
- `api/routes/auth.py` — Login route; uses static credentials from `Config` and issues JWTs.
- `api/utils/zone_manager.py` — Core logic: loading/saving zones with dnspython, TTL/SOA serial management, PTR auto-management.
- `mock_data/` — example zone files used by the container mounts and local testing.

Important project-specific behaviors and patterns
- Blueprints: API routes are organized as Flask Blueprints under `api/routes/` and mounted with prefixes in `app.create_app()`.
- Auth: All `/api/record/*` endpoints require JWT; the login endpoint is `/api/auth/login` and uses `Config.ADMIN_USERNAME/ADMIN_PASSWORD`.
- Zone file handling:
  - `ZoneManager` uses dnspython to parse and write zone files (see `_load_zone`, `_save_zone`).
  - If a zone file is missing, `ZoneManager` will create an empty zone (useful for local tests).
  - Names: use `@` for origin; otherwise, non-FQDN names are appended to `Config.DOMAIN_ORIGIN` (defaults to `contoh.com.`) internally. Many helpers append a trailing dot if missing.
  - Automatic PTR management: when A records are added/removed/updated, the manager updates reverse zone files configured via `Config.INTERNAL_REVERSE_RECORD_DB` / `EXTERNAL_REVERSE_RECORD_DB`.
  - SOA serial update: serial is incremented by +1 on every save (simple increment; not YYYYMMDDNN).
  - update_record currently deletes then adds and saves once; this can be risky if add fails after delete — be conservative when changing this logic.
- API expectations:
  - `GET /api/record/list?view=internal|external` returns records; frontend expects each record to include an `id` field (md5 of name|type|content).
  - `POST /api/record/add` expects JSON `{view,name,type,content,ttl?}`. `type` must be a DNS type recognized by dnspython.
  - Use `Authorization: Bearer <token>` header for protected routes.

Local developer workflows
- Using Docker Compose (recommended):
  - Update the `volumes` mounts in `docker-compose.yaml` if you want to point to different host paths.
  - Start: `docker-compose up --build` (from repo root). This exposes the API at `http://localhost:8084` and web UI at `http://localhost:8085`.
- Running API locally (no container):
  - Ensure Python deps from `api/requirements.txt` are installed.
  - Export or set env vars used in `api/config.py` (`JWT_SECRET_KEY`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, and DB path vars) or rely on defaults.
  - Run: `python api/app.py` (it creates an app and runs Flask on port 5000).
- Frontend dev (no container):
  - In `web-ui/`: `npm install` then `npm run dev` to run Vite dev server.

Practical examples (useful for agent-driven changes/tests)
- Login and use token to list internal records:
```bash
# login
curl -s -X POST http://localhost:8084/api/auth/login -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"admin123"}' | jq -r .access_token

# list records (replace TOKEN):
curl -s "http://localhost:8084/api/record/list?view=internal" -H "Authorization: Bearer TOKEN"
```
- Add an A record (example):
```bash
curl -X POST http://localhost:8084/api/record/add \
  -H "Content-Type: application/json" -H "Authorization: Bearer TOKEN" \
  -d '{"view":"internal","name":"test","type":"A","content":"10.0.12.99","ttl":300}'
```

Conventions to follow when editing code
- Keep API routes thin: business logic belongs in `api/utils/` (see `ZoneManager`).
- Prefer working with the `ZoneManager` API rather than editing zone files directly.
- Preserve the behaviour that `list_records` returns record dicts with keys `name`, `type`, `content`, `ttl` and that the route adds an `id`.
- Tests: none are present — when adding tests, mock zone files in `mock_data/` and prefer a temporary copy so you don't overwrite the sample data.

Integration points and external dependencies
- dnspython is the key library (`dns.*` imports in `zone_manager.py`). Changes to zone logic must account for dnspython's object model.
- Frontend communicates with the API via the `/api/*` endpoints; make sure CORS and JWT flows remain compatible.
- `docker-compose.yaml` binds host sample zone files from `mock_data/`; CI or reviewers may run the compose file.

Safety notes & gotchas
- Zone file creation: ZoneManager will create missing files — be careful when testing destructive endpoints.
- Serial behaviour: SOA serial increment is naive. If you need production-ready serial handling, refactor to date-based serials.
- Atomicity: `update_record` is delete-then-add on the same in-memory zone object; consider building the final zone in-memory and saving once to avoid partial states.

If anything here is unclear or you'd like us to expand examples (tests, CI commands, or a safer `update_record`), tell me which area to expand and I will iterate.
