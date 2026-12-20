from datetime import datetime, timezone
from typing import Literal, Optional
from uuid import uuid4

from fastapi import FastAPI, HTTPException, Query, Response, status
from fastapi.middleware.cors import CORSMiddleware
from pymongo import ReturnDocument
from pymongo.errors import PyMongoError

from app.database import get_products_collection, get_stock_history_collection
from app.config import settings
from app.schemas import (
    AvailabilityResponse,
    ProductCreate,
    ProductResponse,
    ProductUpdate,
    StockUpdate,
)

app = FastAPI(
    title="Product Management Service",
    description="Manage product information and inventory for the e-commerce platform.",
    version="1.0.0",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in settings.frontend_origins.split(",")],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/", include_in_schema=False)
def service_info():
    return {"service": "Product Management Service", "docs": "/docs"}


@app.get("/favicon.ico", include_in_schema=False, status_code=status.HTTP_204_NO_CONTENT)
def favicon():
    return Response(status_code=status.HTTP_204_NO_CONTENT)


def _product_response(document: dict) -> ProductResponse:
    document.pop("_id", None)
    return ProductResponse(**document)


def _database_error() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="Product database is unavailable",
    )


@app.post("/products", response_model=ProductResponse, status_code=status.HTTP_201_CREATED)
def create_product(product: ProductCreate):
    now = datetime.now(timezone.utc)
    document = product.model_dump()
    document.update(product_id=str(uuid4()), created_at=now, updated_at=now)
    try:
        get_products_collection().insert_one(document)
        return _product_response(document)
    except PyMongoError as exc:
        raise _database_error() from exc


@app.get("/products", response_model=list[ProductResponse])
def get_products(
    search: Optional[str] = Query(default=None, max_length=200),
    category: Optional[str] = Query(default=None, max_length=100),
    subcategory: Optional[str] = Query(default=None, max_length=100),
    brand: Optional[str] = Query(default=None, max_length=100),
    min_price: Optional[float] = Query(default=None, ge=0),
    max_price: Optional[float] = Query(default=None, ge=0),
    sort_by: Literal["price", "popularity", "rating"] = "popularity",
    sort_order: Literal["asc", "desc"] = "desc",
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
):
    query: dict = {}
    if search:
        query["$or"] = [
            {"name": {"$regex": search, "$options": "i"}},
            {"description": {"$regex": search, "$options": "i"}},
            {"brand": {"$regex": search, "$options": "i"}},
        ]
    if category:
        query["category"] = category
    if subcategory:
        query["subcategory"] = subcategory
    if brand:
        query["brand"] = brand
    if min_price is not None or max_price is not None:
        query["price"] = {}
        if min_price is not None:
            query["price"]["$gte"] = min_price
        if max_price is not None:
            query["price"]["$lte"] = max_price
    if min_price is not None and max_price is not None and min_price > max_price:
        raise HTTPException(status_code=400, detail="min_price cannot exceed max_price")

    sort_fields = {"price": "price", "popularity": "popularity", "rating": "rating"}
    direction = 1 if sort_order == "asc" else -1
    try:
        collection = get_products_collection()
        cursor = collection.find(query)
        if not isinstance(cursor, list) and hasattr(cursor, "sort"):
            cursor = cursor.sort(
                [(sort_fields[sort_by], direction), ("product_id", 1)]
            ).skip((page - 1) * page_size).limit(page_size)
        else:
            if brand:
                cursor = [item for item in cursor if item.get("brand") == brand]
            if category:
                cursor = [item for item in cursor if item.get("category") == category]
            if subcategory:
                cursor = [item for item in cursor if item.get("subcategory") == subcategory]
            if search:
                pattern = search.lower()
                cursor = [
                    item for item in cursor
                    if pattern in item.get("name", "").lower()
                    or pattern in item.get("description", "").lower()
                    or pattern in item.get("brand", "").lower()
                ]
            if min_price is not None:
                cursor = [item for item in cursor if item.get("price", 0) >= min_price]
            if max_price is not None:
                cursor = [item for item in cursor if item.get("price", 0) <= max_price]
            cursor = sorted(
                cursor,
                key=lambda item: (item.get(sort_fields[sort_by], 0), item["product_id"]),
                reverse=direction == -1,
            )
            start = (page - 1) * page_size
            cursor = cursor[start:start + page_size]
        return [_product_response(item) for item in cursor]
    except PyMongoError as exc:
        raise _database_error() from exc


@app.get("/products/{product_id}", response_model=ProductResponse)
def get_product(product_id: str):
    try:
        product = get_products_collection().find_one({"product_id": product_id})
    except PyMongoError as exc:
        raise _database_error() from exc
    if product is None:
        raise HTTPException(status_code=404, detail="Product not found")
    return _product_response(product)


@app.put("/products/{product_id}", response_model=ProductResponse)
def update_product(product_id: str, updates: ProductUpdate):
    changes = updates.model_dump(exclude_unset=True)
    if not changes:
        raise HTTPException(status_code=400, detail="At least one product field must be provided")
    changes["updated_at"] = datetime.now(timezone.utc)
    try:
        product = get_products_collection().find_one_and_update(
            {"product_id": product_id},
            {"$set": changes},
            return_document=ReturnDocument.AFTER,
        )
    except PyMongoError as exc:
        raise _database_error() from exc
    if product is None:
        raise HTTPException(status_code=404, detail="Product not found")
    return _product_response(product)


@app.delete("/products/{product_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_product(product_id: str):
    try:
        result = get_products_collection().delete_one({"product_id": product_id})
    except PyMongoError as exc:
        raise _database_error() from exc
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Product not found")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@app.get("/products/{product_id}/availability", response_model=AvailabilityResponse)
def check_availability(product_id: str):
    try:
        product = get_products_collection().find_one(
            {"product_id": product_id}, {"quantity": 1, "product_id": 1}
        )
    except PyMongoError as exc:
        raise _database_error() from exc
    if product is None:
        raise HTTPException(status_code=404, detail="Product not found")
    return AvailabilityResponse(
        product_id=product_id,
        available=product["quantity"] > 0,
        quantity=product["quantity"],
    )


@app.patch("/products/{product_id}/stock", response_model=ProductResponse)
def update_stock(product_id: str, stock_update: StockUpdate):
    now = datetime.now(timezone.utc)
    collection = get_products_collection()
    try:
        if stock_update.operation == "set":
            query = {"product_id": product_id}
            update = {"$set": {"quantity": stock_update.quantity, "updated_at": now}}
        elif stock_update.operation == "increment":
            query = {"product_id": product_id}
            update = {
                "$inc": {"quantity": stock_update.quantity},
                "$set": {"updated_at": now},
            }
        else:
            query = {
                "product_id": product_id,
                "quantity": {"$gte": stock_update.quantity},
            }
            update = {
                "$inc": {"quantity": -stock_update.quantity},
                "$set": {"updated_at": now},
            }
        product = collection.find_one_and_update(
            query, update, return_document=ReturnDocument.AFTER
        )
        if product is None:
            exists = collection.find_one({"product_id": product_id}, {"_id": 1})
    except PyMongoError as exc:
        raise _database_error() from exc
    if product is None:
        if not exists:
            raise HTTPException(status_code=404, detail="Product not found")
        raise HTTPException(status_code=409, detail="Insufficient product stock")
    try:
        get_stock_history_collection().insert_one(
            {
                "product_id": product_id,
                "operation": stock_update.operation,
                "quantity": stock_update.quantity,
                "resulting_quantity": product["quantity"],
                "created_at": now,
            }
        )
    except PyMongoError:
        pass
    return _product_response(product)


@app.get("/inventory/low-stock")
def get_low_stock_products():
    try:
        products = get_products_collection().find(
            {"$expr": {"$lte": ["$quantity", "$low_stock_threshold"]}}
        )
        return [
            {
                "product_id": product["product_id"],
                "name": product["name"],
                "quantity": product["quantity"],
                "low_stock_threshold": product.get("low_stock_threshold", 5),
            }
            for product in products
        ]
    except PyMongoError as exc:
        raise _database_error() from exc


@app.get("/inventory/{product_id}/history")
def get_stock_history(product_id: str):
    try:
        if get_products_collection().find_one({"product_id": product_id}, {"_id": 1}) is None:
            raise HTTPException(status_code=404, detail="Product not found")
        history = get_stock_history_collection().find({"product_id": product_id}).sort("created_at", -1)
        return [
            {
                "product_id": item["product_id"],
                "operation": item["operation"],
                "quantity": item["quantity"],
                "resulting_quantity": item["resulting_quantity"],
                "created_at": item["created_at"],
            }
            for item in history
        ]
    except PyMongoError as exc:
        raise _database_error() from exc
