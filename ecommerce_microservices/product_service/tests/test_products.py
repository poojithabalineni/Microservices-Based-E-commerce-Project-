from fastapi.testclient import TestClient
from datetime import datetime, timezone

from app.main import app


class FakeCollection:
    def __init__(self):
        self.products = {}

    def insert_one(self, document):
        self.products[document["product_id"]] = document.copy()

    def find(self, query=None):
        return list(self.products.values())

    def find_one(self, query, projection=None):
        product = self.products.get(query["product_id"])
        if product and "quantity" in query:
            if product["quantity"] < query["quantity"]["$gte"]:
                return None
        return product.copy() if product else None

    def find_one_and_update(self, query, update, return_document=None):
        product = self.find_one(query)
        if product is None:
            return None
        product = self.products[query["product_id"]]
        if "$set" in update:
            product.update(update["$set"])
        if "$inc" in update:
            for key, amount in update["$inc"].items():
                product[key] += amount
        return product.copy()


def test_product_inventory_and_atomic_stock_updates(monkeypatch):
    import app.main as product_main

    collection = FakeCollection()
    monkeypatch.setattr(product_main, "get_products_collection", lambda: collection)
    client = TestClient(app)

    created = client.post(
        "/products",
        json={
            "name": "iPhone 16",
            "description": "Phone",
            "price": 799.99,
            "quantity": 5,
            "category": "Phones",
        },
    )
    assert created.status_code == 201
    product_id = created.json()["product_id"]
    assert client.patch(
        f"/products/{product_id}/stock",
        json={"quantity": 2, "operation": "decrement"},
    ).json()["quantity"] == 3
    assert client.patch(
        f"/products/{product_id}/stock",
        json={"quantity": 4, "operation": "decrement"},
    ).status_code == 409
    assert client.get(f"/products/{product_id}/availability").json() == {
        "product_id": product_id,
        "available": True,
        "quantity": 3,
    }


def test_product_validation_rejects_non_positive_price():
    client = TestClient(app)
    response = client.post(
        "/products",
        json={"name": "Bad", "price": 0, "quantity": 1, "category": "Other"},
    )
    assert response.status_code == 422
    assert client.put("/products/missing", json={"price": None}).status_code == 422


def test_root_and_favicon_do_not_return_not_found():
    client = TestClient(app)

    assert client.get("/").json() == {
        "service": "Product Management Service",
        "docs": "/docs",
    }
    assert client.get("/favicon.ico").status_code == 204


def test_product_search_filter_sort_and_pagination(monkeypatch):
    import app.main as product_main

    collection = FakeCollection()
    collection.products = {
        "p1": {
            "product_id": "p1",
            "name": "Blue Phone",
            "description": "Smartphone",
            "price": 500,
            "quantity": 10,
            "category": "Phones",
            "brand": "Acme",
            "rating": 4.5,
            "popularity": 20,
            "created_at": datetime.now(timezone.utc),
            "updated_at": datetime.now(timezone.utc),
        },
        "p2": {
            "product_id": "p2",
            "name": "Red Phone",
            "description": "Smartphone",
            "price": 900,
            "quantity": 2,
            "category": "Phones",
            "brand": "Acme",
            "rating": 4.8,
            "popularity": 30,
            "created_at": datetime.now(timezone.utc),
            "updated_at": datetime.now(timezone.utc),
        },
    }
    monkeypatch.setattr(product_main, "get_products_collection", lambda: collection)
    client = TestClient(app)

    result = client.get("/products?brand=Acme&sort_by=price&sort_order=asc&page=1&page_size=1")
    assert result.status_code == 200
    assert len(result.json()) == 1
    assert result.json()[0]["product_id"] == "p1"
    assert client.get("/products?search=Red").json()[0]["name"] == "Red Phone"
