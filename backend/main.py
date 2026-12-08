from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv

load_dotenv()

from api.routes import router as fields_router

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


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok", "service": "leafguard-backend"}