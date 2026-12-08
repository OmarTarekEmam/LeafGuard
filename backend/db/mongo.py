import os
from pymongo import MongoClient
from pymongo.database import Database

MONGO_URI = os.getenv("LEAFGUARD_MONGO_URI", "mongodb://localhost:27017")
DB_NAME = os.getenv("LEAFGUARD_DB_NAME", "leafguard")

_client: MongoClient | None = None


def get_db() -> Database:
    """Return a shared PyMongo database handle for local MongoDB."""
    global _client
    if _client is None:
        _client = MongoClient(MONGO_URI, serverSelectionTimeoutMS=2500)
    return _client[DB_NAME]