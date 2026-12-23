# LeafGuard

LeafGuard is a React dashboard and FastAPI service for analyzing potato fields
with Sentinel-2 imagery. The frontend displays spectral indices, pass history,
cloud cover, and field overlays.

## Current features

- Database-backed login with expiring sessions and hashed passwords.
- Administrators are stored in `tech_team`. Inspectors are stored in
  `inspector` and can be created and assigned fields from **Inspectors**.
- Inspectors can create fields and access assigned fields. The admin's
  **Field overview** shows recorded creators and can filter by inspector.
- Field boundaries and planting dates are saved in PostgreSQL/PostGIS.
- Satellite analysis saves pass history, indices, and overlays in
  `sentinel2_image.details`. Reopening a field restores its saved analysis.
- Updates process dates after the last saved pass and retain earlier passes.
  Opening a saved field on a new UTC day checks for newer imagery.
- A warning appears for fields with no clear analysis or whose latest clear
  image is over five days old. **Update analysis** checks for newer imagery.

## Requirements

- Python 3.13
- Node.js 24.x and npm
- Internet access for Sentinel-2 scene discovery and imagery from Microsoft
  Planetary Computer

## Run locally on Windows

Use PowerShell terminals from the repository root. Initialize the database
and login before signing in to the frontend.

### 1. Start the backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
python -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

The API is available at `http://127.0.0.1:8000`; interactive API documentation
is at `http://127.0.0.1:8000/docs`.

Field storage requires PostgreSQL with PostGIS. Set `DATABASE_URL` in
`backend/.env` to your database connection string, using the
`postgresql+psycopg://` driver. The API also accepts `postgresql://` URLs.
Keep credentials private. The schema is in `backend/db/leafguard_schema_v3.sql`.

For a new local database, set `POSTGRES_USER`, `POSTGRES_PASSWORD`,
`POSTGRES_DB` and `DB_PORT` in `backend/.env`, and use a matching
`DATABASE_URL`. From `backend`, run `docker compose up -d`. The SQL file
runs only when the database volume is first initialized. For an existing
database, point `DATABASE_URL` at it and ensure the schema is installed.
Do not remove the database volume to update an existing installation.

Example settings to replace locally in `backend/.env`

```dotenv
POSTGRES_USER=leafguard
POSTGRES_PASSWORD=replace-with-a-strong-password
POSTGRES_DB=leafguard
DB_PORT=5433
DATABASE_URL=postgresql+psycopg://leafguard:replace-with-a-strong-password@localhost:5433/leafguard
```

Use the same password in both settings and URL-encode special characters in
the connection URL. Keep this file out of Git.

The field overview reads from PostgreSQL. Creating and editing fields saves
their boundaries and planting dates there. Archiving hides a field from the
active list while retaining its related records.

The backend command above stays running. Use another terminal for the
initialization commands in step 3, then start the frontend in step 2.

### 2. Start the frontend

In the second terminal:

```powershell
cd frontend
npm ci
npm run dev
```

Open `http://localhost:5173`. The frontend uses
`http://127.0.0.1:8000` as its default API URL. To override it locally, create
`frontend/.env.local` with:

```dotenv
VITE_API_BASE=http://127.0.0.1:8000
```

### 3. Initialize or migrate login

From the backend directory, with PostgreSQL running and the v3 schema installed:

For a new installation:

```powershell
.\.venv\Scripts\python.exe setup_auth.py --name "LeafGuard Admin" --email admin@example.com
```

For an existing installation with an admin previously stored in inspector:

```powershell
.\.venv\Scripts\python.exe setup_auth.py --migrate-only
```

The migration moves legacy admins to tech_team, keeps their password hashes,
and revokes their old sessions. Sign in again with the same credentials.
Back up the database first. If a legacy admin has inspection, report, alert,
or zone history, migration stops to protect those records and requires manual
resolution. Admin field ownership is cleared because owner_id references
inspectors. Admins retain access to all fields.

Regular inspectors are stored in inspector. Use **Inspectors** in the sidebar
to create accounts, manage field assignments, and reset passwords.
Sessions are stored as token hashes in auth_session. Passwords use salted
scrypt hashes. For deployment use HTTPS, restricted CORS and shared login
rate limiting.

## Satellite history and freshness

The first analysis loads imagery from the planting date. Later updates start
after the most recent saved pass, including cloudy passes. If no newer scenes
are available, the saved history is retained. Editing a field invalidates its
saved dashboard analysis so it can be recalculated for the new boundary or date.

The saved result is under `sentinel2_image.details.dashboard_result`, including
`passes` and `timeline`. The `checked_at` key records the last check in UTC.
Freshness is based on the age of the latest clear pass. A successful check can
still leave a field marked stale if recent imagery is cloudy or unavailable.

## Database structure

The base schema is in `backend/db/leafguard_schema_v3.sql`. Running
`setup_auth.py` also applies the authentication migrations.

| Table | Purpose |
|---|---|
| `tech_team` | Administrator accounts |
| `inspector` | Inspector accounts |
| `auth_session` | Hashed session tokens and expiration times |
| `inspector_field` | Inspector-to-field assignments |
| `field` | Field names, boundaries, planting dates and creator references |
| `sentinel2_image` | Satellite analysis history in `details.dashboard_result`, plus the last check time |
| `zone` | Optional monitoring areas within fields |

The base schema also defines `iot_device`, `sensor_metric`,
`sensor_reading`, `stress_patch`, `zone_index`, `risk_rule`,
`risk_score`, `alert`, `alert_recipient`, `inspector_zone`,
`inspection`, `report` and `password_reset` for additional monitoring
and record types. Some of these tables are reserved for future workflows.

Each `sentinel2_image` row links to a field through `field_id`. Its
`details` contains saved passes, timeline and `checked_at`. Inspectors
are linked to fields through `inspector_field`. Administrators have access
to all fields.

## Docker database setup

Install Docker Desktop and make sure Docker is running. The Compose file
`backend/docker-compose.yml` starts PostgreSQL 16 with PostGIS using
`postgis/postgis:16-3.4`. It stores data in the named volume
`leafguard_data`.

1. Create `backend/.env` using the example settings above. Choose your own
   password and match the port and credentials in `DATABASE_URL`.
2. From the project root, start the database and check its status

   ```powershell
   cd backend
   docker compose up -d
   docker compose ps
   ```

3. Once the database is healthy, initialize the administrator using step 3
   above. For an existing installation, use the migration command instead.
4. To inspect logs or stop the database

   ```powershell
   docker compose logs db
   docker compose stop
   ```

The base SQL runs on the first startup of a new volume. Restarting the
container preserves data. Avoid `docker compose down -v` unless you
intend to delete the database volume and its records.

## Optional Ralstonia model

The spectral-indices analysis works without a trained model. The Ralstonia
machine-learning mode is unavailable until a compatible
`backend/ml/leafguard_iso_forest.joblib` artifact is provided. The model
artifact is not included in this repository.

## Build the frontend

From `frontend/`, run:

```powershell
npm run build
```
