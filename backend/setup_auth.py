"""Migrate authentication and initialize a tech-team administrator."""
import argparse
from getpass import getpass
from sqlalchemy import text
from db.postgres import get_engine
from services.auth_migration import migrate_auth
from services.security import hash_password


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--email")
    parser.add_argument("--name")
    parser.add_argument("--migrate-only", action="store_true")
    args = parser.parse_args()
    if not args.migrate_only:
        email = (args.email or "").strip().lower()
        if "@" not in email or not (args.name or "").strip():
            parser.error("Provide --name and --email, or use --migrate-only.")
        password = getpass("Administrator password (12+ characters): ")
        if not 12 <= len(password) <= 128 or password != getpass("Confirm password: "):
            parser.error("Passwords must match and contain 12–128 characters.")
    with get_engine().begin() as conn:
        migrate_auth(conn)
        if not args.migrate_only:
            if conn.execute(text("SELECT 1 FROM tech_team WHERE password_hash IS NOT NULL LIMIT 1")).first():
                raise SystemExit("An administrator already exists. Use --migrate-only to migrate a legacy account.")
            if conn.execute(text("SELECT 1 FROM inspector WHERE lower(email)=:email UNION ALL SELECT 1 FROM tech_team WHERE lower(email)=:email"), {"email": email}).first():
                raise SystemExit("This email already exists.")
            conn.execute(text("""INSERT INTO tech_team (name, email, password_hash)
                VALUES (:name, :email, :password)"""),
                {"name": args.name.strip(), "email": email, "password": hash_password(password)})
    print("Authentication migration complete." if args.migrate_only else "Administrator created in tech_team.")

if __name__ == "__main__":
    main()
