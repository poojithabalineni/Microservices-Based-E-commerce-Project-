from datetime import datetime, timezone
from uuid import uuid4

from fastapi import FastAPI, HTTPException, Response, status
from pymongo import ReturnDocument
from pymongo.errors import PyMongoError

from app.database import get_products_collection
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
def get_products():
    try:
        return [_product_response(item) for item in get_products_collection().find()]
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
    return _product_response(product)
