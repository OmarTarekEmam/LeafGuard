-- Apply to existing LeafGuard databases as well as new installations.
ALTER TABLE inspector ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'inspector' CHECK (role IN ('admin', 'inspector'));
ALTER TABLE inspector ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;
CREATE TABLE IF NOT EXISTS auth_session (
    token_hash TEXT PRIMARY KEY,
    inspector_id INTEGER NOT NULL REFERENCES inspector(inspector_id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS auth_session_expiry ON auth_session(expires_at);
CREATE TABLE IF NOT EXISTS inspector_field (
    inspector_id INTEGER NOT NULL REFERENCES inspector(inspector_id) ON DELETE CASCADE,
    field_id INTEGER NOT NULL REFERENCES field(field_id) ON DELETE CASCADE,
    PRIMARY KEY (inspector_id, field_id)
);
INSERT INTO inspector_field (inspector_id, field_id) SELECT owner_id, field_id FROM field WHERE owner_id IS NOT NULL ON CONFLICT DO NOTHING;
