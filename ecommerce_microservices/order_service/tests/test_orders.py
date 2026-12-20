from datetime import datetime, timezone

import httpx
import pytest
from fastapi.testclient import TestClient
from pymongo.errors import PyMongoError

from app.main import app


class FakeCollection:
    def __init__(self):
        self.orders = {}

    def insert_one(self, document):
        self.orders[document["order_id"]] = document.copy()

    def find(self, query=None):
        return list(self.orders.values())

    def find_one(self, query):
        order = self.orders.get(query["order_id"])
        return order.copy() if order else None

    def find_one_and_update(self, query, update, return_document=None):
        order = self.orders.get(query["order_id"])
        expected_status = query.get("order_status")
        if isinstance(expected_status, dict) and "$in" in expected_status:
            if order is None or order["order_status"] not in expected_status["$in"]:
                return None
        elif order is None or order["order_status"] != expected_status:
            return None
        order.update(update["$set"])
        return order.copy()

    def update_one(self, query, update):
        order = self.orders.get(query["order_id"])
        if order and order["order_status"] == query["order_status"]:
            order.update(update["$set"])


@pytest.mark.anyio
async def test_order_reserves_and_restores_stock(monkeypatch):
    import app.main as order_main

    collection = FakeCollection()
    stock = {"quantity": 5}
    product = {
        "name": "iPhone 16",
        "price": 800,
        "quantity": stock["quantity"],
    }
    monkeypatch.setattr(order_main, "get_orders_collection", lambda: collection)

    async def product_request(method, path, *, json=None):
        if method == "GET":
            return httpx.Response(200, json=product, request=httpx.Request(method, path))
        if json["operation"] == "decrement":
            if stock["quantity"] < json["quantity"]:
                return httpx.Response(
                    409,
                    json={"detail": "Insufficient stock"},
                    request=httpx.Request(method, path),
                )
            stock["quantity"] -= json["quantity"]
        else:
            stock["quantity"] += json["quantity"]
        return httpx.Response(
            200, json={"quantity": stock["quantity"]}, request=httpx.Request(method, path)
        )

    monkeypatch.setattr(order_main, "product_request", product_request)
    with TestClient(app) as client:
        created = client.post(
            "/orders", json={"customer_id": "customer-1", "product_id": "p1", "quantity": 2}
        )
        assert created.status_code == 201
        order_id = created.json()["order_id"]
        assert created.json()["total_price"] == 1600
        assert stock["quantity"] == 3
        assert client.post(
            "/orders", json={"customer_id": "customer-2", "product_id": "p1", "quantity": 4}
        ).status_code == 409

        cancelled = client.put(f"/orders/{order_id}/cancel")
        assert cancelled.status_code == 200
        assert cancelled.json()["order_status"] == "CANCELLED"
        assert stock["quantity"] == 5
        assert client.put(f"/orders/{order_id}/cancel").status_code == 409
        assert len(client.get("/orders").json()) == 1


def test_invalid_order_quantity_is_rejected():
    response = TestClient(app).post(
        "/orders", json={"customer_id": "customer-1", "product_id": "p1", "quantity": 0}
    )
    assert response.status_code == 422


def test_root_and_favicon_do_not_return_not_found():
    client = TestClient(app)

    assert client.get("/").json() == {
        "service": "Order Management Service",
        "docs": "/docs",
    }
    assert client.get("/favicon.ico").status_code == 204


@pytest.mark.anyio
async def test_order_write_failure_restores_reserved_stock(monkeypatch):
    import app.main as order_main

    class FailingCollection:
        def insert_one(self, document):
            raise PyMongoError("database unavailable")

    stock = {"quantity": 5}
    monkeypatch.setattr(order_main, "get_orders_collection", lambda: FailingCollection())

    async def product_request(method, path, *, json=None):
        if method == "GET":
            payload = {"name": "iPhone 16", "price": 800, "quantity": stock["quantity"]}
        elif json["operation"] == "decrement":
            stock["quantity"] -= json["quantity"]
            payload = {"quantity": stock["quantity"]}
        else:
            stock["quantity"] += json["quantity"]
            payload = {"quantity": stock["quantity"]}
        return httpx.Response(200, json=payload, request=httpx.Request(method, path))

    monkeypatch.setattr(order_main, "product_request", product_request)
    with TestClient(app) as client:
        response = client.post(
            "/orders", json={"customer_id": "customer-1", "product_id": "p1", "quantity": 2}
        )

    assert response.status_code == 503
    assert stock["quantity"] == 5


@pytest.mark.anyio
async def test_multi_product_order(monkeypatch):
    import app.main as order_main

    collection = FakeCollection()
    stock = {"p1": 5, "p2": 3}
    products = {
        "p1": {"name": "Phone", "price": 800, "quantity": 5},
        "p2": {"name": "Case", "price": 20, "quantity": 3},
    }
    monkeypatch.setattr(order_main, "get_orders_collection", lambda: collection)

    async def product_request(method, path, *, json=None):
        if method == "GET":
            product_id = path.rsplit("/", 1)[-1]
            return httpx.Response(200, json=products[product_id], request=httpx.Request(method, path))
        product_id = path.rsplit("/", 2)[-2]
        if json["operation"] == "decrement":
            stock[product_id] -= json["quantity"]
        else:
            stock[product_id] += json["quantity"]
        return httpx.Response(200, json={"quantity": stock[product_id]}, request=httpx.Request(method, path))

    monkeypatch.setattr(order_main, "product_request", product_request)
    with TestClient(app) as client:
        response = client.post(
            "/orders",
            json={
                "customer_id": "customer-1",
                "items": [
                    {"product_id": "p1", "quantity": 2},
                    {"product_id": "p2", "quantity": 1},
                ],
            },
        )

    assert response.status_code == 201
    assert response.json()["total_price"] == 1620
    assert len(response.json()["items"]) == 2
    assert stock == {"p1": 3, "p2": 2}
