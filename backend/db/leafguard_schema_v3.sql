-- LeafGuard database schema v3 -- "generalized" edition (PostgreSQL 16 + PostGIS)
-- Design rule: keep stable facts in real columns, put things that are still
-- changing (sensor types, new indices, alert kinds) in lookup rows or JSONB,

CREATE EXTENSION IF NOT EXISTS postgis;

-- ============ Users ============
CREATE TABLE inspector (
    inspector_id  SERIAL PRIMARY KEY,
    name          TEXT NOT NULL,
    phone_num     TEXT,
    email         TEXT NOT NULL UNIQUE,
    password_hash TEXT,                         -- NULL for Google sign-in users (bcrypt/argon2 hash only)
    google_id     TEXT UNIQUE
);

CREATE TABLE tech_team (
    tech_team_id  SERIAL PRIMARY KEY,
    name          TEXT NOT NULL,
    specialty     TEXT,
    email         TEXT UNIQUE,
    password_hash TEXT
);

CREATE TABLE password_reset (                   -- "Forgot password" verification code
    reset_id      SERIAL PRIMARY KEY,
    inspector_id  INT NOT NULL REFERENCES inspector(inspector_id) ON DELETE CASCADE,
    code_hash     TEXT NOT NULL,
    expires_at    TIMESTAMPTZ NOT NULL,
    used          BOOLEAN NOT NULL DEFAULT FALSE
);

-- ============ Fields and zones ============
CREATE TABLE field (
    field_id       SERIAL PRIMARY KEY,
    owner_id       INT REFERENCES inspector(inspector_id),     -- "My fields"
    name           TEXT NOT NULL,
    location       GEOGRAPHY(Point, 4326),
    area           NUMERIC(10,2),                              -- hectares
    crop_type      TEXT NOT NULL DEFAULT 'potato',
    boundary       GEOMETRY(Polygon, 4326) NOT NULL,           -- outline drawn in the app
    planting_date  DATE NOT NULL,
    is_archived    BOOLEAN NOT NULL DEFAULT FALSE,
    extra          JSONB NOT NULL DEFAULT '{}'                 -- room for new field settings
);
CREATE INDEX field_boundary_gix ON field USING GIST (boundary);

-- Fixed monitoring areas. Optional: nothing requires a zone to exist.
CREATE TABLE zone (
    zone_id       SERIAL PRIMARY KEY,
    field_id      INT NOT NULL REFERENCES field(field_id) ON DELETE CASCADE,
    tech_team_id  INT REFERENCES tech_team(tech_team_id),
    name          TEXT NOT NULL,
    boundary      GEOMETRY(Polygon, 4326) NOT NULL,
    UNIQUE (field_id, name)
);
CREATE INDEX zone_boundary_gix ON zone USING GIST (boundary);

-- ============ Sensors (flexible) ============
CREATE TABLE iot_device (
    device_id     SERIAL PRIMARY KEY,
    device_code   TEXT UNIQUE,                                  -- e.g. 'LG-IOT-1'
    device_type   TEXT NOT NULL DEFAULT 'esp32_station',        -- free text, new kinds need no migration
    field_id      INT REFERENCES field(field_id) ON DELETE SET NULL,
    zone_id       INT REFERENCES zone(zone_id) ON DELETE SET NULL,   -- optional
    tech_team_id  INT REFERENCES tech_team(tech_team_id),
    status        TEXT NOT NULL DEFAULT 'active',               -- active / inactive / faulty ... (backend validates)
    install_date  DATE,
    location      GEOMETRY(Point, 4326),
    last_seen     TIMESTAMPTZ,
    attributes    JSONB NOT NULL DEFAULT '{}'                   -- battery, signal, firmware, anything else
);

-- What can be measured. Add a row here to support a new sensor.
CREATE TABLE sensor_metric (
    metric      TEXT PRIMARY KEY,           -- 'soil_temp', 'soil_ph', ...
    unit        TEXT,
    min_value   DOUBLE PRECISION,           -- plausible range, used to reject bad readings
    max_value   DOUBLE PRECISION,
    description TEXT
);
INSERT INTO sensor_metric (metric, unit, min_value, max_value, description) VALUES
 ('soil_temp',     'degC', -10, 60,  'Soil temperature'),
 ('soil_moisture', '%',      0, 100, 'Soil moisture'),
 ('soil_ph',       'pH',     0, 14,  'Soil pH'),
 ('soil_ec',       'dS/m',   0, 20,  'Soil electrical conductivity'),
 ('air_temp',      'degC', -20, 60,  'Air temperature'),
 ('humidity',      '%',      0, 100, 'Air humidity');

-- One row per measurement ("long" format): a new metric never changes this table.
CREATE TABLE sensor_reading (
    reading_id  BIGSERIAL PRIMARY KEY,
    device_id   INT NOT NULL REFERENCES iot_device(device_id) ON DELETE CASCADE,
    zone_id     INT REFERENCES zone(zone_id) ON DELETE SET NULL,     -- optional
    ts          TIMESTAMPTZ NOT NULL,
    metric      TEXT NOT NULL REFERENCES sensor_metric(metric),
    value       DOUBLE PRECISION NOT NULL,
    UNIQUE (device_id, ts, metric)                                   -- blocks duplicate uploads
);
CREATE INDEX sensor_reading_device_ts ON sensor_reading (device_id, ts DESC);
CREATE INDEX sensor_reading_zone_ts   ON sensor_reading (zone_id, ts DESC);

-- Reject impossible values automatically (uses the range in sensor_metric)
CREATE FUNCTION check_reading_range() RETURNS trigger AS $$
DECLARE m sensor_metric%ROWTYPE;
BEGIN
    SELECT * INTO m FROM sensor_metric WHERE metric = NEW.metric;
    IF (m.min_value IS NOT NULL AND NEW.value < m.min_value)
    OR (m.max_value IS NOT NULL AND NEW.value > m.max_value) THEN
        RAISE EXCEPTION 'value % out of range for metric %', NEW.value, NEW.metric;
    END IF;
    RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER sensor_reading_range BEFORE INSERT OR UPDATE ON sensor_reading
    FOR EACH ROW EXECUTE FUNCTION check_reading_range();

-- ============ Satellite analysis ============
CREATE TABLE sentinel2_image (
    image_id            SERIAL PRIMARY KEY,
    field_id            INT NOT NULL REFERENCES field(field_id) ON DELETE CASCADE,
    acquisition_date    DATE NOT NULL,
    dap                 INT,                                    -- days after planting
    cloud_cover         REAL CHECK (cloud_cover BETWEEN 0 AND 100),  -- whole scene
    cloud_pct           REAL CHECK (cloud_pct BETWEEN 0 AND 100),    -- over this field only
    is_cloudy           BOOLEAN NOT NULL DEFAULT FALSE,
    file_path           TEXT,                                   -- rasters/overlays stay on disk
    ndvi                REAL,
    ndmi                REAL,
    ndre                REAL,
    ndwi                REAL,
    other_indices       JSONB NOT NULL DEFAULT '{}',            -- e.g. {"EVI":0.4,"SAVI":0.3} later, no migration
    max_focal_risk_pct  REAL CHECK (max_focal_risk_pct BETWEEN 0 AND 100),
    affected_area_pct   REAL CHECK (affected_area_pct BETWEEN 0 AND 100),
    status              TEXT,                                   -- normal / watch / stressed / cloudy
    model_mode          TEXT NOT NULL DEFAULT 'spectral_indices',
    details             JSONB NOT NULL DEFAULT '{}',            -- clear_passes_analyzed, overlay info, ...
    UNIQUE (field_id, acquisition_date, model_mode)             -- re-analysing in another mode no longer clashes
);
CREATE INDEX sentinel2_field_date ON sentinel2_image (field_id, acquisition_date DESC);

CREATE TABLE stress_patch (
    patch_id        BIGSERIAL PRIMARY KEY,
    image_id        INT NOT NULL REFERENCES sentinel2_image(image_id) ON DELETE CASCADE,
    patch_no        INT,                                        -- the pipeline's own patch id
    geom            GEOMETRY(Geometry, 4326) NOT NULL,
    level           TEXT NOT NULL,                              -- watch / stressed
    mean_risk_pct   REAL CHECK (mean_risk_pct BETWEEN 0 AND 100),
    max_risk_pct    REAL CHECK (max_risk_pct BETWEEN 0 AND 100),
    area_m2         INT CHECK (area_m2 >= 0),
    primary_driver  TEXT,
    properties      JSONB NOT NULL DEFAULT '{}'
);
CREATE INDEX stress_patch_image ON stress_patch (image_id);
CREATE INDEX stress_patch_geom_gix ON stress_patch USING GIST (geom);

-- Optional: indices per fixed zone (only used if you define zones)
CREATE TABLE zone_index (
    image_id         INT NOT NULL REFERENCES sentinel2_image(image_id) ON DELETE CASCADE,
    zone_id          INT NOT NULL REFERENCES zone(zone_id) ON DELETE CASCADE,
    ndvi REAL, ndmi REAL, ndre REAL, ndwi REAL,
    other_indices    JSONB NOT NULL DEFAULT '{}',
    valid_pixel_pct  REAL CHECK (valid_pixel_pct BETWEEN 0 AND 100),
    is_valid         BOOLEAN NOT NULL DEFAULT TRUE,
    PRIMARY KEY (image_id, zone_id)
);

-- ============ Risk engine ============
CREATE TABLE risk_rule (
    rule_id       SERIAL PRIMARY KEY,
    tech_team_id  INT REFERENCES tech_team(tech_team_id),
    thresholds    JSONB NOT NULL,
    version       INT NOT NULL DEFAULT 1,
    is_active     BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE UNIQUE INDEX one_active_rule ON risk_rule (is_active) WHERE is_active;
INSERT INTO risk_rule (thresholds, version, is_active) VALUES   -- the values currently hard-coded in the backend
 ('{"watch_pct":35,"stressed_pct":60,"affected_area_pct":10,"min_clear_fraction":0.40}', 1, TRUE);

CREATE TABLE risk_score (
    risk_id        BIGSERIAL PRIMARY KEY,
    field_id       INT NOT NULL REFERENCES field(field_id) ON DELETE CASCADE,
    image_id       INT REFERENCES sentinel2_image(image_id) ON DELETE SET NULL,   -- satellite pass it came from
    zone_id        INT REFERENCES zone(zone_id) ON DELETE CASCADE,                -- optional
    rule_id        INT NOT NULL REFERENCES risk_rule(rule_id),
    calculated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    score          REAL NOT NULL CHECK (score BETWEEN 0 AND 100),
    level          TEXT NOT NULL,                                                 -- normal / watch / stressed
    factors        JSONB NOT NULL DEFAULT '{}'                                    -- what drove the score (satellite, sensors, ...)
);
CREATE INDEX risk_score_field_time ON risk_score (field_id, calculated_at DESC);

-- ============ Alerts and follow-up ============
CREATE TABLE alert (
    alert_id    SERIAL PRIMARY KEY,
    field_id    INT REFERENCES field(field_id) ON DELETE CASCADE,
    risk_id     BIGINT UNIQUE REFERENCES risk_score(risk_id) ON DELETE CASCADE,   -- Risk_Score 1 --- 0..1 Alert
    device_id   INT REFERENCES iot_device(device_id) ON DELETE SET NULL,          -- for device/data-quality alerts
    alert_type  TEXT NOT NULL,              -- inspect / monitor / data_quality / (new kinds later)
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    message     TEXT NOT NULL,
    priority    TEXT NOT NULL DEFAULT 'medium',
    payload     JSONB NOT NULL DEFAULT '{}'
);

CREATE TABLE alert_recipient (
    alert_id      INT NOT NULL REFERENCES alert(alert_id) ON DELETE CASCADE,
    inspector_id  INT NOT NULL REFERENCES inspector(inspector_id) ON DELETE CASCADE,
    sent_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    is_read       BOOLEAN NOT NULL DEFAULT FALSE,
    PRIMARY KEY (alert_id, inspector_id)
);

CREATE TABLE inspector_zone (
    inspector_id  INT NOT NULL REFERENCES inspector(inspector_id) ON DELETE CASCADE,
    zone_id       INT NOT NULL REFERENCES zone(zone_id) ON DELETE CASCADE,
    PRIMARY KEY (inspector_id, zone_id)
);

CREATE TABLE inspection (               -- "Log inspection" screen (lab confirmation happens outside LeafGuard)
    inspection_id  SERIAL PRIMARY KEY,
    alert_id       INT REFERENCES alert(alert_id) ON DELETE SET NULL,
    inspector_id   INT NOT NULL REFERENCES inspector(inspector_id),
    field_id       INT NOT NULL REFERENCES field(field_id),
    zone_id        INT REFERENCES zone(zone_id),
    patch_id       BIGINT REFERENCES stress_patch(patch_id) ON DELETE SET NULL,
    visit_date     DATE NOT NULL,
    follow_up      TEXT,
    observations   TEXT,
    photo_paths    TEXT[],
    status         TEXT NOT NULL DEFAULT 'logged'
);

CREATE TABLE report (                   -- "Reports" screen
    report_id     SERIAL PRIMARY KEY,
    field_id      INT NOT NULL REFERENCES field(field_id) ON DELETE CASCADE,
    inspector_id  INT REFERENCES inspector(inspector_id),
    period        TEXT NOT NULL DEFAULT 'weekly',
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    summary       TEXT,
    file_path     TEXT
);

-- ============ Handy views ============
CREATE VIEW field_latest_status AS
SELECT DISTINCT ON (f.field_id)
       f.field_id, f.name, s.acquisition_date, s.status, s.max_focal_risk_pct,
       s.affected_area_pct, s.ndvi, s.ndre, s.ndmi, s.ndwi
FROM field f
LEFT JOIN sentinel2_image s ON s.field_id = f.field_id AND NOT s.is_cloudy
WHERE NOT f.is_archived
ORDER BY f.field_id, s.acquisition_date DESC;

CREATE VIEW sensor_latest AS            -- newest value of each metric for each device
SELECT DISTINCT ON (device_id, metric) device_id, metric, value, ts
FROM sensor_reading
ORDER BY device_id, metric, ts DESC;
