from datetime import datetime, timedelta, timezone
import secrets

from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError, SQLAlchemyError

from db.postgres import get_engine
from services.security import hash_password, verify_password, token_hash

router = APIRouter(prefix="/api/auth", tags=["authentication"])
admin_router = APIRouter(prefix="/api/inspectors", tags=["inspectors"])
bearer = HTTPBearer(auto_error=False)


def unavailable(exc):
    raise HTTPException(503, "Authentication database unavailable. Check database setup.") from exc


def public_user(row):
    return {"id": row["inspector_id"], "name": row["name"], "email": row["email"], "role": row["role"]}


def current_user(credentials: HTTPAuthorizationCredentials | None = Depends(bearer)):
    if not credentials:
        raise HTTPException(401, "Please sign in.")
    try:
        with get_engine().connect() as conn:
            row = conn.execute(text("""SELECT i.inspector_id, i.name, i.email, 'inspector' AS role
                FROM auth_session s JOIN inspector i ON i.inspector_id=s.inspector_id
                WHERE s.token_hash=:hash AND s.expires_at > now() AND i.is_active
                UNION ALL
                SELECT t.tech_team_id AS inspector_id, t.name, t.email, 'admin' AS role
                FROM auth_session s JOIN tech_team t ON t.tech_team_id=s.tech_team_id
                WHERE s.token_hash=:hash AND s.expires_at > now() AND t.is_active"""),
                {"hash": token_hash(credentials.credentials)}).mappings().first()
    except (SQLAlchemyError, RuntimeError) as exc:
        unavailable(exc)
    if not row:
        raise HTTPException(401, "Your session has expired. Please sign in again.")
    return public_user(row)


def admin_user(user=Depends(current_user)):
    if user["role"] != "admin":
        raise HTTPException(403, "Administrator access required.")
    return user


class LoginInput(BaseModel):
    email: str = Field(max_length=254)
    password: str = Field(max_length=128)


@router.post("/login")
def login(payload: LoginInput):
    try:
        with get_engine().begin() as conn:
            rows = conn.execute(text("""SELECT inspector_id, name, email, 'inspector' AS role,
                password_hash, is_active FROM inspector WHERE lower(email)=:email
                UNION ALL
                SELECT tech_team_id AS inspector_id, name, email, 'admin' AS role,
                password_hash, is_active FROM tech_team WHERE lower(email)=:email"""),
                {"email": payload.email.strip().lower()}).mappings().all()
            row = rows[0] if len(rows) == 1 else None
            # Perform a password derivation even for unknown accounts.
            encoded = row["password_hash"] if row and row["password_hash"] else (
                "scrypt:00000000000000000000000000000000:" + "00" * 64)
            valid = verify_password(payload.password, encoded)
            if not row or not valid or not row["is_active"]:
                raise HTTPException(401, "The email or password is incorrect.")
            token = secrets.token_urlsafe(32)
            conn.execute(text("DELETE FROM auth_session WHERE expires_at <= now()"))
            principal_column = "tech_team_id" if row["role"] == "admin" else "inspector_id"
            conn.execute(text(f"""INSERT INTO auth_session (token_hash, {principal_column}, expires_at)
                VALUES (:hash, :id, :expires)"""), {
                "hash": token_hash(token), "id": row["inspector_id"],
                "expires": datetime.now(timezone.utc) + timedelta(hours=12),
            })
            return {"token": token, "user": public_user(row)}
    except (SQLAlchemyError, RuntimeError) as exc:
        unavailable(exc)


@router.get("/me")
def me(user=Depends(current_user)):
    return user


@router.post("/logout", status_code=204)
def logout(credentials: HTTPAuthorizationCredentials | None = Depends(bearer)):
    if credentials:
        try:
            with get_engine().begin() as conn:
                conn.execute(text("DELETE FROM auth_session WHERE token_hash=:hash"),
                             {"hash": token_hash(credentials.credentials)})
        except (SQLAlchemyError, RuntimeError) as exc:
            unavailable(exc)


class InspectorInput(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=12, max_length=128)
    phone: str | None = Field(default=None, max_length=50)
    fieldIds: list[int] = Field(default_factory=list)

    @field_validator("name", "email")
    @classmethod
    def clean(cls, value, info):
        value = value.strip()
        if not value or (info.field_name == "email" and ("@" not in value or " " in value)):
            raise ValueError("Enter a valid name and email.")
        return value.lower() if info.field_name == "email" else value


class AssignmentInput(BaseModel):
    fieldIds: list[int]


def set_fields(conn, inspector_id, ids):
    ids = sorted(set(ids))
    if ids:
        found = conn.execute(text("SELECT field_id FROM field WHERE field_id = ANY(:ids) AND NOT is_archived"),
                             {"ids": ids}).scalars().all()
        if len(found) != len(ids):
            raise HTTPException(422, "One or more fields do not exist or are archived.")
    conn.execute(text("DELETE FROM inspector_field WHERE inspector_id=:id"), {"id": inspector_id})
    for field_id in ids:
        conn.execute(text("INSERT INTO inspector_field (inspector_id, field_id) VALUES (:id, :field)"),
                     {"id": inspector_id, "field": field_id})


@admin_router.get("")
def list_inspectors(user=Depends(admin_user)):
    try:
        with get_engine().connect() as conn:
            rows = conn.execute(text("""SELECT i.inspector_id, i.name, i.email, i.role, i.phone_num,
                i.is_active, ARRAY(SELECT field_id FROM inspector_field f
                WHERE f.inspector_id=i.inspector_id ORDER BY field_id) AS "fieldIds"
                FROM inspector i ORDER BY i.name""")).mappings()
            return [dict(row) for row in rows]
    except (SQLAlchemyError, RuntimeError) as exc:
        unavailable(exc)


@admin_router.post("", status_code=201)
def create_inspector(payload: InspectorInput, user=Depends(admin_user)):
    try:
        with get_engine().begin() as conn:
            # Serialize case-insensitive account creation.
            conn.execute(text("SELECT pg_advisory_xact_lock(7419322)"))
            if conn.execute(text("""SELECT 1 FROM inspector WHERE lower(email)=:email
                UNION ALL SELECT 1 FROM tech_team WHERE lower(email)=:email"""),
                            {"email": payload.email}).first():
                raise HTTPException(409, "An account with this email already exists.")
            row = conn.execute(text("""INSERT INTO inspector (name, email, phone_num, password_hash, role)
                VALUES (:name, :email, :phone, :password, 'inspector')
                RETURNING inspector_id, name, email, role"""), {
                "name": payload.name, "email": payload.email, "phone": payload.phone,
                "password": hash_password(payload.password),
            }).mappings().one()
            set_fields(conn, row["inspector_id"], payload.fieldIds)
            return public_user(row)
    except IntegrityError as exc:
        raise HTTPException(409, "Account already exists or assignment is invalid.") from exc
    except (SQLAlchemyError, RuntimeError) as exc:
        unavailable(exc)


@admin_router.put("/{inspector_id}/fields", status_code=204)
def assign_fields(inspector_id: int, payload: AssignmentInput, user=Depends(admin_user)):
    try:
        with get_engine().begin() as conn:
            found = conn.execute(text("SELECT inspector_id FROM inspector WHERE inspector_id=:id FOR UPDATE"),
                                 {"id": inspector_id}).first()
            if not found:
                raise HTTPException(404, "Inspector not found.")
            set_fields(conn, inspector_id, payload.fieldIds)
    except (SQLAlchemyError, RuntimeError) as exc:
        unavailable(exc)

class PasswordResetInput(BaseModel):
    password: str = Field(min_length=12, max_length=128)


@admin_router.put("/{inspector_id}/password", status_code=204)
def reset_password(inspector_id: int, payload: PasswordResetInput, user=Depends(admin_user)):
    try:
        with get_engine().begin() as conn:
            result = conn.execute(text("""UPDATE inspector SET password_hash=:password
                WHERE inspector_id=:id RETURNING inspector_id"""),
                {"id": inspector_id, "password": hash_password(payload.password)}).first()
            if not result:
                raise HTTPException(404, "Inspector not found.")
            conn.execute(text("DELETE FROM auth_session WHERE inspector_id=:id"), {"id": inspector_id})
    except (SQLAlchemyError, RuntimeError) as exc:
        unavailable(exc)
