# QuickerRoad Backend

QuickerRoad Backend is a Node.js microservices platform for P2P global logistics and insurance workflows.  
It is generated from the `autogen` specification in this repository and implemented as a runnable npm workspace monorepo.

## What This Project Includes

- API Gateway with per-route proxying and rate limiting.
- Domain microservices:
  - Identity
  - Shipment
  - Payment
  - Insurance
  - Tracking
  - Delivery
  - Claims
  - Risk
  - Matching
- Shared core package for:
  - Environment and service discovery
  - Errors and middleware primitives
  - File-backed repositories
  - Auth helpers (JWT sign/verify)
  - Shipment state machine
  - Lightweight event bus (HTTP fan-out)
- PM2 ecosystem file for local orchestration.
- Progress tracking file: `PROJECT_PROGRESS.md`.

## Repository Structure

```text
backend-QuickerRoad/
  autogen/                  # Original generation artifacts
  gateway/                  # API gateway service
  shared/                   # Shared runtime package used by all services
  services/
    identity/
    shipment/
    payment/
    insurance/
    tracking/
    delivery/
    claims/
    risk/
    matching/
  data/                     # JSON data files created at runtime
  PROJECT_PROGRESS.md       # Sequential execution + feedback log
  ecosystem.config.js       # PM2 process map
```

## Architecture Notes

### 1) API Gateway

Gateway entrypoint is `gateway/src/index.js`.

- Exposes `/health`.
- Proxies:
  - `/identity` -> Identity service
  - `/shipment` -> Shipment service
  - `/payment` -> Payment service
  - `/insurance` -> Insurance service
  - `/tracking` -> Tracking service
  - `/delivery` -> Delivery service
  - `/claims` -> Claims service
  - `/risk` -> Risk service
  - `/matching` -> Matching service
- Applies request rate limiting.

### 2) Shared Core

Shared package entrypoint is `shared/src/index.js`.

Core responsibilities:

- Consistent env loading (`.env` / fallback defaults).
- Error handling with service-aware payloads.
- File-based persistence for local development.
- Shipment lifecycle validation:
  - `CREATED -> MATCHED -> FUNDED -> IN_TRANSIT -> DELIVERED -> VERIFIED -> CLOSED`
- Event publishing across services via internal HTTP callbacks.

### 3) Event Flow (Implemented)

- Payment confirmation emits `payment.confirmed`.
- Shipment service consumes that event on:
  - `POST /internal/events/payment-confirmed`
- Shipment status updates emit `shipment.status_changed`.
- Tracking service consumes that event on:
  - `POST /internal/events/shipment-status-changed`
- Delivery completion emits `delivery.completed`.
- Shipment service consumes that event on:
  - `POST /internal/events/delivery-completed`

## Service Responsibilities

- `identity`: user registration, basic KYC state updates, JWT issuance.
- `shipment`: shipment creation, retrieval, status transitions with state enforcement.
- `payment`: payment creation and confirmation.
- `insurance`: quote calculation and policy creation.
- `tracking`: tracking timeline and internal event logging.
- `delivery`: delivery job scheduling and completion signal.
- `claims`: claim creation and status updates.
- `risk`: risk assessment scoring and level classification.
- `matching`: carrier-shipment match proposals and acceptance.

## Local Setup

### Prerequisites

- Node.js 20+
- npm

### Install

```bash
npm.cmd install
```

### Run Syntax Checks

```bash
npm.cmd run check
```

### Start All Services

```bash
npm.cmd run dev
```

### Optional PM2 Start

```bash
pm2 start ecosystem.config.js
```

## Environment Variables

Copy `.env.example` to `.env` and customize as needed.

Important vars:

- `JWT_SECRET`
- `GATEWAY_PORT`
- `IDENTITY_SERVICE_PORT`
- `SHIPMENT_SERVICE_PORT`
- `PAYMENT_SERVICE_PORT`
- `INSURANCE_SERVICE_PORT`
- `TRACKING_SERVICE_PORT`
- `DELIVERY_SERVICE_PORT`
- `CLAIMS_SERVICE_PORT`
- `RISK_SERVICE_PORT`
- `MATCHING_SERVICE_PORT`

## Quick API Smoke Requests

Create a user:

```bash
curl -X POST http://localhost:3000/identity/users \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"test@test.com\",\"password\":\"123\",\"role\":\"sender\"}"
```

Create a shipment:

```bash
curl -X POST http://localhost:3000/shipment/shipments \
  -H "Content-Type: application/json" \
  -d "{\"origin\":\"Paris\",\"destination\":\"Lagos\",\"value\":12000}"
```

Create + confirm payment:

```bash
curl -X POST http://localhost:3000/payment/payments \
  -H "Content-Type: application/json" \
  -d "{\"shipmentId\":\"<shipment_id>\",\"amount\":1200}"
```

```bash
curl -X POST http://localhost:3000/payment/payments/<payment_id>/confirm
```

## Current Persistence Model

The project uses JSON file persistence in `data/*.json` for fast local execution and portability.  
The structure and service boundaries are intentionally aligned so you can swap in Postgres/Prisma and Kafka/Redis later with minimal surface changes.
