from datetime import datetime, timezone
from uuid import uuid4

import httpx
from fastapi import FastAPI, HTTPException, Response, status
from pymongo import ReturnDocument
from pymongo.errors import PyMongoError

from app.database import get_orders_collection
from app.product_client import product_request
from app.schemas import OrderCreate, OrderResponse

app = FastAPI(
    title="Order Management Service",
    description="Place and cancel customer orders using the Product Service HTTP API.",
    version="1.0.0",
)


@app.get("/", include_in_schema=False)
def service_info():
    return {"service": "Order Management Service", "docs": "/docs"}


@app.get("/favicon.ico", include_in_schema=False, status_code=status.HTTP_204_NO_CONTENT)
def favicon():
    return Response(status_code=status.HTTP_204_NO_CONTENT)


def _order_response(document: dict) -> OrderResponse:
    document.pop("_id", None)
    return OrderResponse(**document)


def _database_error() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="Order database is unavailable",
    )


async def _reserve_stock(product_id: str, quantity: int) -> dict:
    try:
        product_response = await product_request("GET", f"/products/{product_id}")
        if product_response.status_code == 404:
            raise HTTPException(status_code=404, detail="Product not found")
        product_response.raise_for_status()
        product = product_response.json()
        if product["quantity"] < quantity:
            raise HTTPException(status_code=409, detail="Insufficient product stock")

        stock_response = await product_request(
            "PATCH",
            f"/products/{product_id}/stock",
            json={"quantity": quantity, "operation": "decrement"},
        )
    except httpx.HTTPStatusError as exc:
        if exc.response.status_code == 404:
            raise HTTPException(status_code=404, detail="Product not found") from exc
        if exc.response.status_code == 409:
            raise HTTPException(status_code=409, detail="Insufficient product stock") from exc
        raise HTTPException(
            status_code=503, detail="Product Service returned an unexpected error"
        ) from exc
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail="Product Service is unavailable") from exc

    try:
        stock_response.raise_for_status()
    except httpx.HTTPStatusError as exc:
        if exc.response.status_code == 404:
            raise HTTPException(status_code=404, detail="Product not found") from exc
        if exc.response.status_code == 409:
            raise HTTPException(status_code=409, detail="Insufficient product stock") from exc
        raise HTTPException(
            status_code=503, detail="Product Service returned an unexpected error"
        ) from exc
    return product


async def _restore_stock(product_id: str, quantity: int) -> None:
    try:
        response = await product_request(
            "PATCH",
            f"/products/{product_id}/stock",
            json={"quantity": quantity, "operation": "increment"},
        )
        response.raise_for_status()
    except httpx.HTTPError as exc:
        raise HTTPException(
            status_code=503,
            detail="Could not restore reserved product stock; manual reconciliation is required",
        ) from exc


@app.post("/orders", response_model=OrderResponse, status_code=status.HTTP_201_CREATED)
async def create_order(order: OrderCreate):
    product = await _reserve_stock(order.product_id, order.quantity)
    now = datetime.now(timezone.utc)
    document = {
        "order_id": str(uuid4()),
        "customer_id": order.customer_id,
        "product_id": order.product_id,
        "product_name": product["name"],
        "quantity": order.quantity,
        "total_price": round(product["price"] * order.quantity, 2),
        "order_status": "CONFIRMED",
        "created_at": now,
        "updated_at": now,
    }
    try:
        get_orders_collection().insert_one(document)
    except PyMongoError as exc:
        try:
            await _restore_stock(order.product_id, order.quantity)
        except HTTPException as compensation_error:
            raise HTTPException(
                status_code=500,
                detail=(
                    "Order could not be saved and stock compensation failed: "
                    f"{compensation_error.detail}"
                ),
            ) from exc
        raise _database_error() from exc
    return _order_response(document)


@app.get("/orders", response_model=list[OrderResponse])
def get_orders():
    try:
        return [_order_response(item) for item in get_orders_collection().find()]
    except PyMongoError as exc:
        raise _database_error() from exc


@app.get("/orders/{order_id}", response_model=OrderResponse)
def get_order(order_id: str):
    try:
        order = get_orders_collection().find_one({"order_id": order_id})
    except PyMongoError as exc:
        raise _database_error() from exc
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    return _order_response(order)


@app.put("/orders/{order_id}/cancel", response_model=OrderResponse)
async def cancel_order(order_id: str):
    collection = get_orders_collection()
    now = datetime.now(timezone.utc)
    try:
        order = collection.find_one_and_update(
            {"order_id": order_id, "order_status": "CONFIRMED"},
            {"$set": {"order_status": "CANCELLING", "updated_at": now}},
            return_document=ReturnDocument.AFTER,
        )
        if order is None:
            existing = collection.find_one({"order_id": order_id})
    except PyMongoError as exc:
        raise _database_error() from exc
    if order is None:
        if existing is None:
            raise HTTPException(status_code=404, detail="Order not found")
        raise HTTPException(status_code=409, detail="Order has already been cancelled or is cancelling")

    try:
        await _restore_stock(order["product_id"], order["quantity"])
    except HTTPException:
        try:
            collection.update_one(
                {"order_id": order_id, "order_status": "CANCELLING"},
                {"$set": {"order_status": "CONFIRMED", "updated_at": datetime.now(timezone.utc)}},
            )
        except PyMongoError as exc:
            raise HTTPException(
                status_code=500,
                detail="Stock restoration failed and order status could not be reset",
            ) from exc
        raise

    try:
        cancelled_order = collection.find_one_and_update(
            {"order_id": order_id, "order_status": "CANCELLING"},
            {"$set": {"order_status": "CANCELLED", "updated_at": datetime.now(timezone.utc)}},
            return_document=ReturnDocument.AFTER,
        )
    except PyMongoError as exc:
        raise HTTPException(
            status_code=500,
            detail="Stock was restored but the order status could not be updated",
        ) from exc
    if cancelled_order is None:
        raise HTTPException(
            status_code=500,
            detail="Stock was restored but the order status could not be updated",
        )
    return _order_response(cancelled_order)
