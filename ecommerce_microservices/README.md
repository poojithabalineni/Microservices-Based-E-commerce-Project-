# Verdant Market — E-commerce Application

A full-stack e-commerce application with a React storefront and two independent FastAPI services. The Product Service owns product data and inventory; the Order Service owns orders and communicates with the Product Service over HTTP. The frontend calls these APIs directly and never reads service databases.

## Architecture

- **Product Service** (`product_service`): manages products and inventory in the `products` collection.
- **Order Service** (`order_service`): manages orders in the `orders` collection. It requests product details and inventory changes through the Product Service API.
- **MongoDB**: shared MongoDB server in Docker Compose, with distinct logical databases (`product_service` and `order_service`).
- **Frontend** (`frontend`): React, TypeScript, Vite, Tailwind CSS, and Axios. The cart is persisted client-side; orders and products are fetched from the live APIs.
- Stock decrements use one MongoDB conditional update (`quantity >= requested quantity`) in the Product Service. This prevents concurrent orders from taking inventory below zero.
- If an order cannot be written after stock has been reserved, the Order Service requests a compensating stock increment. If compensation itself fails, the API reports that manual reconciliation is needed.
- Cancellation uses a `CANCELLING` intermediate status so two simultaneous cancellation requests cannot both restore the same stock.

## Technologies

Python 3.9+, FastAPI, Pydantic v2, PyMongo, HTTPX, React, TypeScript, Vite, Tailwind CSS, Docker Compose, and Pytest/Vitest.

## Project structure

```text
ecommerce_microservices/
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── hooks/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── store/
│   │   └── types/
│   ├── .env.example
│   ├── Dockerfile
│   └── package.json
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
- Node.js 20+ and npm for the frontend

## Run with Docker Compose

From this directory:

```bash
docker compose up --build -d
```

The APIs are available at:

- Product Service: <http://localhost:18001/docs>
- Order Service: <http://localhost:8002/docs>
- Storefront: <http://localhost:5175>

Docker Compose publishes Product Service on host port `18001` because port `8001` may be used by other applications. The frontend is published on port `5175` to avoid collisions with common development servers. The Order Service uses `http://product_service:8001` internally. Stop the services with `docker compose down`; add `-v` only if you also want to remove persisted MongoDB data.

## Run the services independently

Start MongoDB separately and keep it running. Then open two terminals in this directory.

Product Service:

```bash
cd product_service
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m uvicorn app.main:app --reload --port 8101
```

Order Service:

```bash
cd order_service
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
PRODUCT_SERVICE_URL=http://127.0.0.1:8101 .venv/bin/python -m uvicorn app.main:app --reload --port 8102
```

The checked-in local `.env` files point MongoDB to `127.0.0.1:27017`. The local commands above use Product port `8101` and Order port `8102`; the Order Service command overrides the Product URL for that setup.

## Run the frontend independently

Start MongoDB and both backend services first. The frontend environment file defaults to the currently used local service ports `8101` and `8102`:

```bash
cd frontend
cp .env.example .env
npm install
npm run dev -- --host 127.0.0.1 --port 5174
```

Open <http://localhost:5174>. To use different backend ports, set `VITE_PRODUCT_API_URL` and `VITE_ORDER_API_URL` in `frontend/.env` and add the frontend origin to each service's `FRONTEND_ORIGINS`.

The storefront supports live product browsing/search/filter/sort, product details, a persisted local cart, order placement with inventory reservation, customer-reference order lookup, order cancellation, and a product/order management dashboard. The manager endpoints currently have no backend authentication, so the admin screen is explicitly not access-controlled and must not be exposed publicly.

Authentication, saved addresses, payments, coupons, reviews, shipments, and notifications are not implemented as backend services yet. The UI does not simulate their success or call invented endpoints. Product images are managed as image URLs because the Product Service has no upload endpoint.

## Environment variables

Each service loads variables from its own `.env` file and can also read them from the process environment.

| Variable | Product Service default | Order Service default | Purpose |
|---|---|---|---|
| `MONGODB_URL` | `mongodb://localhost:27017` | `mongodb://localhost:27017` | MongoDB server URL |
| `DATABASE_NAME` | `product_service` | `order_service` | Service-owned database |
| `PRODUCT_SERVICE_URL` | — | `http://localhost:8001` in Compose; `http://127.0.0.1:8101` for the local example | Product Service base URL |
| `FRONTEND_ORIGINS` | `http://localhost:5173` and local variants | `http://localhost:5173` and local variants | Comma-separated browser origins allowed by CORS |

Use the provided `.env.example` files as templates. Compose sets container-specific service names and database names automatically.

## API endpoints

### Product Service (container `:8001`; Compose host `:18001`; local example `:8101`)

| Method | Path | Description |
|---|---|---|
| `POST` | `/products` | Create a product |
| `GET` | `/products` | List products |
| `GET` | `/products/{product_id}` | Get one product |
| `PUT` | `/products/{product_id}` | Update provided product fields |
| `DELETE` | `/products/{product_id}` | Delete a product |
| `GET` | `/products/{product_id}/availability` | Return available status and current quantity |
| `PATCH` | `/products/{product_id}/stock` | Set, increment, or atomically decrement stock |
| `GET` | `/inventory/low-stock` | List products at or below their low-stock threshold |
| `GET` | `/inventory/{product_id}/history` | Retrieve stock update history |

Stock update request examples:

```json
{"quantity": 2, "operation": "decrement"}
```

Supported operations are `set` (the default), `increment`, and `decrement`. Quantity must be non-negative; stock adjustments must be greater than zero.

Product listing supports search, filtering, sorting, and pagination:

```text
GET /products?search=phone&category=Phones&brand=Acme&min_price=100&max_price=1000&sort_by=price&sort_order=asc&page=1&page_size=20
```

Products can include images, subcategory, brand, specifications, rating, popularity, availability, and a low-stock threshold.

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
| `PATCH` | `/orders/{order_id}/status` | Apply an allowed order status transition |

Create-order request:

```json
{
  "customer_id": "customer-123",
  "product_id": "product-id-from-create-response",
  "quantity": 2
}
```

Multiple products can be submitted in one order:

```json
{
  "customer_id": "customer-123",
  "items": [
    {"product_id": "phone-id", "quantity": 1},
    {"product_id": "case-id", "quantity": 2}
  ]
}
```

Send `Idempotency-Key: <unique-key>` with order creation to return the existing order for a repeated request from the same customer.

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

1. Create a product with quantity 5 using `POST http://localhost:18001/products`; save its `product_id`.
2. Retrieve it with `GET /products/{product_id}` and confirm quantity is 5.
3. Place an order for 2 with `POST http://localhost:8002/orders`; confirm status `CONFIRMED`.
4. Retrieve the product again; quantity should be 3.
5. Try ordering 4 more units; expect `409 Insufficient product stock`.
6. Cancel the first order with `PUT /orders/{order_id}/cancel`; expect status `CANCELLED`.
7. Retrieve the product; quantity should again be 5.
8. Retrieve all orders with `GET http://localhost:8002/orders`.

Example commands (set the product ID from the create response):

```bash
curl -X POST http://localhost:18001/products \
  -H 'Content-Type: application/json' \
  -d '{"name":"iPhone 16","description":"128 GB smartphone","price":799.99,"quantity":5,"category":"Phones"}'

curl -X POST http://localhost:8002/orders \
  -H 'Content-Type: application/json' \
  -d '{"customer_id":"customer-123","product_id":"PRODUCT_ID","quantity":2}'
```

## Automated tests

The backend tests use in-memory fake collections and mock inter-service HTTP calls; they do not require a running MongoDB server. Frontend component tests use Vitest and Testing Library.

```bash
(cd product_service && pip install -r requirements.txt && pytest)
(cd order_service && pip install -r requirements.txt && pytest)
(cd frontend && npm install && npm test && npm run build)
```
