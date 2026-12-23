from pathlib import Path
from sqlalchemy import text


def migrate_auth(conn):
    for filename in ("auth_migration.sql", "tech_admin_migration.sql"):
        source = (Path(__file__).resolve().parents[1] / "db" / filename).read_text(encoding="utf-8-sig")
        for statement in source.split(";"):
            if statement.strip():
                conn.execute(text(statement))
    conn.execute(text("SELECT pg_advisory_xact_lock(7419321)"))
    admins = conn.execute(text("""SELECT inspector_id, name, email, phone_num, password_hash, is_active
        FROM inspector WHERE role='admin'""")).mappings().all()
    for admin in admins:
        ident = admin["inspector_id"]
        if conn.execute(text("SELECT 1 FROM tech_team WHERE lower(email)=lower(:email)"), admin).first():
            raise RuntimeError("A tech_team account already uses a legacy admin email. Resolve the duplicate before migration.")
        for table in ("inspection", "report", "alert_recipient", "inspector_zone"):
            if conn.execute(text(f"SELECT 1 FROM {table} WHERE inspector_id=:id LIMIT 1"), {"id": ident}).first():
                raise RuntimeError(f"Legacy admin has records in {table}. Migration stopped to preserve history.")
        conn.execute(text("""INSERT INTO tech_team (name, email, password_hash, is_active)
            VALUES (:name, :email, :password_hash, :is_active)"""), dict(admin))
        conn.execute(text("UPDATE field SET owner_id=NULL WHERE owner_id=:id"), {"id": ident})
        conn.execute(text("DELETE FROM inspector WHERE inspector_id=:id"), {"id": ident})
