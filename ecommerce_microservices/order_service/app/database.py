from functools import lru_cache

from pymongo import MongoClient
from pymongo.collection import Collection

from app.config import settings


@lru_cache
def get_mongo_client() -> MongoClient:
    return MongoClient(settings.mongodb_url, serverSelectionTimeoutMS=5000)


def get_orders_collection() -> Collection:
    return get_mongo_client()[settings.database_name]["orders"]


def get_idempotency_collection() -> Collection:
    return get_mongo_client()[settings.database_name]["idempotency"]
