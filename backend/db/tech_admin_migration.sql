ALTER TABLE tech_team ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE auth_session ALTER COLUMN inspector_id DROP NOT NULL;
ALTER TABLE auth_session ADD COLUMN IF NOT EXISTS tech_team_id INTEGER REFERENCES tech_team(tech_team_id) ON DELETE CASCADE CHECK ((inspector_id IS NULL) <> (tech_team_id IS NULL));
