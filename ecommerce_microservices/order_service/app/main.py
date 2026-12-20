from datetime import datetime, timezone
from typing import Optional
from uuid import uuid4

import httpx
from fastapi import FastAPI, Header, HTTPException, Query, Response, status
from fastapi.middleware.cors import CORSMiddleware
from pymongo import ReturnDocument
from pymongo.errors import PyMongoError

from app.database import get_idempotency_collection, get_orders_collection
from app.config import settings
from app.product_client import product_request
from app.schemas import OrderCreate, OrderResponse

app = FastAPI(
    title="Order Management Service",
    description="Place and cancel customer orders using the Product Service HTTP API.",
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
async def create_order(
    order: OrderCreate,
    idempotency_key: Optional[str] = Header(default=None, alias="Idempotency-Key"),
):
    if idempotency_key:
        try:
            existing = get_idempotency_collection().find_one(
                {"customer_id": order.customer_id, "key": idempotency_key}
            )
        except PyMongoError as exc:
            raise _database_error() from exc
        if existing:
            existing_order = get_orders_collection().find_one(
                {"order_id": existing["order_id"]}
            )
            if existing_order:
                return _order_response(existing_order)

    if order.items:
        requested_items = [(item.product_id, item.quantity) for item in order.items]
    else:
        requested_items = [(order.product_id, order.quantity)]

    reserved_items = []
    try:
        for product_id, quantity in requested_items:
            product = await _reserve_stock(product_id, quantity)
            reserved_items.append((product_id, quantity, product))
    except HTTPException as reservation_error:
        for product_id, quantity, _ in reversed(reserved_items):
            try:
                await _restore_stock(product_id, quantity)
            except HTTPException:
                pass
        raise reservation_error

    now = datetime.now(timezone.utc)
    response_items = [
        {
            "product_id": product_id,
            "product_name": product["name"],
            "quantity": quantity,
            "unit_price": round(product["price"], 2),
            "line_total": round(product["price"] * quantity, 2),
        }
        for product_id, quantity, product in reserved_items
    ]
    document = {
        "order_id": str(uuid4()),
        "customer_id": order.customer_id,
        "items": response_items,
        "total_price": round(sum(item["line_total"] for item in response_items), 2),
        "order_status": "CONFIRMED",
        "created_at": now,
        "updated_at": now,
    }
    if len(response_items) == 1:
        document["product_id"] = response_items[0]["product_id"]
        document["product_name"] = response_items[0]["product_name"]
        document["quantity"] = response_items[0]["quantity"]

    try:
        get_orders_collection().insert_one(document)
        if idempotency_key:
            get_idempotency_collection().insert_one(
                {
                    "customer_id": order.customer_id,
                    "key": idempotency_key,
                    "order_id": document["order_id"],
                    "created_at": now,
                }
            )
    except PyMongoError as exc:
        compensation_errors = []
        for product_id, quantity, _ in reversed(reserved_items):
            try:
                await _restore_stock(product_id, quantity)
            except HTTPException as compensation_error:
                compensation_errors.append(f"{product_id}: {compensation_error.detail}")
        if compensation_errors:
            raise HTTPException(
                status_code=500,
                detail="Order could not be saved and stock compensation failed: "
                + "; ".join(compensation_errors),
            ) from exc
        raise _database_error() from exc
    return _order_response(document)


@app.get("/orders", response_model=list[OrderResponse])
def get_orders(customer_id: Optional[str] = Query(default=None, max_length=200)):
    try:
        query = {"customer_id": customer_id} if customer_id else {}
        return [_order_response(item) for item in get_orders_collection().find(query)]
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
            {"order_id": order_id, "order_status": {"$in": ["PENDING", "PAYMENT_PENDING", "CONFIRMED", "PROCESSING"]}},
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

    items_to_restore = order.get("items")
    if not items_to_restore:
        items_to_restore = [
            {
                "product_id": order["product_id"],
                "quantity": order["quantity"],
            }
        ]

    try:
        for item in items_to_restore:
            await _restore_stock(item["product_id"], item["quantity"])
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


@app.patch("/orders/{order_id}/status", response_model=OrderResponse)
def update_order_status(order_id: str, order_status: str):
    allowed = {
        "PENDING": {"PAYMENT_PENDING", "CONFIRMED", "FAILED", "CANCELLED"},
        "PAYMENT_PENDING": {"CONFIRMED", "FAILED", "CANCELLED"},
        "CONFIRMED": {"PROCESSING", "CANCELLED"},
        "PROCESSING": {"PACKED", "CANCELLED"},
        "PACKED": {"SHIPPED"},
        "SHIPPED": {"OUT_FOR_DELIVERY"},
        "OUT_FOR_DELIVERY": {"DELIVERED"},
        "DELIVERED": set(),
        "CANCELLED": set(),
        "FAILED": set(),
    }
    if order_status not in {status for targets in allowed.values() for status in targets}:
        raise HTTPException(status_code=422, detail="Invalid order status")
    try:
        existing = get_orders_collection().find_one({"order_id": order_id})
    except PyMongoError as exc:
        raise _database_error() from exc
    if existing is None:
        raise HTTPException(status_code=404, detail="Order not found")
    if order_status not in allowed.get(existing["order_status"], set()):
        raise HTTPException(
            status_code=409,
            detail=f"Invalid status transition from {existing['order_status']} to {order_status}",
        )
    try:
        updated = get_orders_collection().find_one_and_update(
            {"order_id": order_id, "order_status": existing["order_status"]},
            {"$set": {"order_status": order_status, "updated_at": datetime.now(timezone.utc)}},
            return_document=ReturnDocument.AFTER,
        )
    except PyMongoError as exc:
        raise _database_error() from exc
    if updated is None:
        raise HTTPException(status_code=409, detail="Order status changed concurrently")
    return _order_response(updated)
