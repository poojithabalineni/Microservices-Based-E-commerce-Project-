# E-commerce Microservices Backend

A beginner-friendly backend-only e-commerce example built as two independent FastAPI services. The Product Service owns product data and inventory; the Order Service owns orders and communicates with the Product Service over HTTP. Neither service reads or writes the other service's database.

## Architecture

- **Product Service** (`product_service`): manages products and inventory in the `products` collection.
- **Order Service** (`order_service`): manages orders in the `orders` collection. It requests product details and inventory changes through the Product Service API.
- **MongoDB**: shared MongoDB server in Docker Compose, with distinct logical databases (`product_service` and `order_service`).
- Stock decrements use one MongoDB conditional update (`quantity >= requested quantity`) in the Product Service. This prevents concurrent orders from taking inventory below zero.
- If an order cannot be written after stock has been reserved, the Order Service requests a compensating stock increment. If compensation itself fails, the API reports that manual reconciliation is needed.
- Cancellation uses a `CANCELLING` intermediate status so two simultaneous cancellation requests cannot both restore the same stock.

## Technologies

Python 3.9+, FastAPI, Pydantic v2, PyMongo, HTTPX, Docker Compose, and Pytest.

## Project structure

```text
ecommerce_microservices/
├── product_service/
│   ├── app/
│   ├── tests/
│   ├── .env.example
│   ├── Dockerfile
│   └── requirements.txt
├── order_service/
│   ├── app/
│   ├── tests/
│   ├── .env.example
│   ├── Dockerfile
│   └── requirements.txt
├── docker-compose.yml
└── README.md
```

## Prerequisites

- Python 3.9+
- MongoDB 7+ locally, or Docker with the Docker Compose plugin
- `curl` or an API client for trying the endpoints

## Run with Docker Compose

From this directory:

```bash
docker compose up --build
```

The APIs are available at:

- Product Service: <http://localhost:8001/docs>
- Order Service: <http://localhost:8002/docs>

The Order Service uses `http://product_service:8001` internally in Docker Compose. Stop the services with `docker compose down`; add `-v` only if you also want to remove persisted MongoDB data.

## Run the services independently

Start MongoDB separately and keep it running. Then open two terminals in this directory.

Product Service:

```bash
cd product_service
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m uvicorn app.main:app --reload --port 8001
```

Order Service:

```bash
cd order_service
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m uvicorn app.main:app --reload --port 8002
```

The checked-in local `.env` files point MongoDB to `127.0.0.1:27017` and configure the Order Service to call `http://127.0.0.1:8001`. Adjust these values if your local MongoDB or service ports differ.

## Environment variables

Each service loads variables from its own `.env` file and can also read them from the process environment.

| Variable | Product Service default | Order Service default | Purpose |
|---|---|---|---|
| `MONGODB_URL` | `mongodb://localhost:27017` | `mongodb://localhost:27017` | MongoDB server URL |
| `DATABASE_NAME` | `product_service` | `order_service` | Service-owned database |
| `PRODUCT_SERVICE_URL` | — | `http://localhost:8001` | Product Service base URL |

Use the provided `.env.example` files as templates. Compose sets container-specific service names and database names automatically.

## API endpoints

### Product Service (`:8001`)

| Method | Path | Description |
|---|---|---|
| `POST` | `/products` | Create a product |
| `GET` | `/products` | List products |
| `GET` | `/products/{product_id}` | Get one product |
| `PUT` | `/products/{product_id}` | Update provided product fields |
| `DELETE` | `/products/{product_id}` | Delete a product |
| `GET` | `/products/{product_id}/availability` | Return available status and current quantity |
| `PATCH` | `/products/{product_id}/stock` | Set, increment, or atomically decrement stock |

Stock update request examples:

```json
{"quantity": 2, "operation": "decrement"}
```

Supported operations are `set` (the default), `increment`, and `decrement`. Quantity must be non-negative; stock adjustments must be greater than zero.

Create-product request:

```json
{
  "name": "iPhone 16",
  "description": "128 GB smartphone",
  "price": 799.99,
  "quantity": 5,
  "category": "Phones"
}
```

### Order Service (`:8002`)

| Method | Path | Description |
|---|---|---|
| `POST` | `/orders` | Place an order (reserves inventory via Product Service) |
| `GET` | `/orders` | List orders |
| `GET` | `/orders/{order_id}` | Get one order |
| `PUT` | `/orders/{order_id}/cancel` | Cancel a confirmed order and restore inventory |

Create-order request:

```json
{
  "customer_id": "customer-123",
  "product_id": "product-id-from-create-response",
  "quantity": 2
}
```

Successful order response (IDs and timestamps are generated):

```json
{
  "order_id": "generated-uuid",
  "customer_id": "customer-123",
  "product_id": "product-id-from-create-response",
  "product_name": "iPhone 16",
  "quantity": 2,
  "total_price": 1599.98,
  "order_status": "CONFIRMED",
  "created_at": "2026-01-01T12:00:00Z",
  "updated_at": "2026-01-01T12:00:00Z"
}
```

## Error behavior

- Invalid request data (including non-positive prices and order quantities): `422`
- Missing products or orders: `404`
- Insufficient stock, repeated cancellation, or cancellation already in progress: `409`
- Empty product update: `400`
- MongoDB or Product Service unavailable: `503`
- Failed order compensation or failed cancellation finalization: `500` with a clear reconciliation message

Errors use FastAPI's JSON `detail` field. Interactive Swagger UI and generated OpenAPI docs are available at `/docs` for both services.

## Verify the complete workflow

With MongoDB and both services running:

1. Create a product with quantity 5 using `POST http://localhost:8001/products`; save its `product_id`.
2. Retrieve it with `GET /products/{product_id}` and confirm quantity is 5.
3. Place an order for 2 with `POST http://localhost:8002/orders`; confirm status `CONFIRMED`.
4. Retrieve the product again; quantity should be 3.
5. Try ordering 4 more units; expect `409 Insufficient product stock`.
6. Cancel the first order with `PUT /orders/{order_id}/cancel`; expect status `CANCELLED`.
7. Retrieve the product; quantity should again be 5.
8. Retrieve all orders with `GET http://localhost:8002/orders`.

Example commands (set the product ID from the create response):

```bash
curl -X POST http://localhost:8001/products \
  -H 'Content-Type: application/json' \
  -d '{"name":"iPhone 16","description":"128 GB smartphone","price":799.99,"quantity":5,"category":"Phones"}'

curl -X POST http://localhost:8002/orders \
  -H 'Content-Type: application/json' \
  -d '{"customer_id":"customer-123","product_id":"PRODUCT_ID","quantity":2}'
```

## Automated tests

The tests use in-memory fake collections and mock the inter-service HTTP calls; they do not require a running MongoDB server.

```bash
cd product_service && pip install -r requirements.txt && pytest
cd ../order_service && pip install -r requirements.txt && pytest
```
