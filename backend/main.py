from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi import HTTPException
from dotenv import load_dotenv
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

load_dotenv()

from api.routes import router as fields_router
from api.fields import router as storage_router
from api.auth import router as auth_router, admin_router
from db.postgres import get_engine

app = FastAPI(
    title="LeafGuard API",
    description="Sentinel-2 L2A spatial screening and Ralstonia R3B2 risk engine",
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_origin_regex=r"http://(localhost|127\.0\.0\.1):\d+",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(fields_router)
app.include_router(storage_router)
app.include_router(auth_router)
app.include_router(admin_router)


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok", "service": "leafguard-backend"}


@app.get("/health/database")
def database_health() -> dict[str, str]:
    try:
        with get_engine().connect() as connection:
            connection.execute(text("SELECT PostGIS_Version()"))
            connection.execute(text("SELECT field_id FROM field LIMIT 0"))
        return {"status": "ok"}
    except (SQLAlchemyError, RuntimeError) as exc:
        raise HTTPException(status_code=503, detail="Database or PostGIS schema unavailable.") from exc
