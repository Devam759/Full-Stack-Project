# BorrowLoop — Community Peer-to-Peer Rental & Borrowing Platform

[![CI/CD Pipeline](https://github.com/Devam759/Full-Stack-Project/actions/workflows/ci.yml/badge.svg)](https://github.com/Devam759/Full-Stack-Project/actions/workflows/ci.yml)
[![Node.js](https://img.shields.io/badge/Node.js-v22%20LTS-339933?logo=node.js)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-18.3-61DAFB?logo=react)](https://react.dev/)
[![Express](https://img.shields.io/badge/Express-5.x-000000?logo=express)](https://expressjs.com/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Atlas%20Replica%20Set-47A248?logo=mongodb)](https://www.mongodb.com/)
[![Redis](https://img.shields.io/badge/Redis-Cache%20%26%20Queues-DC382D?logo=redis)](https://redis.io/)
[![License](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

BorrowLoop is a hyper-local peer-to-peer equipment sharing and rental platform. Members join verified neighborhood or campus communities, list idle gear, book items with atomic date-locking, hold refundable **Demo money** deposits in a double-entry escrow ledger, and complete in-person handovers via rotating QR codes.

---

## Live Deployments

- **Web Application**: [https://full-stack-project-six-opal.vercel.app](https://full-stack-project-six-opal.vercel.app)
- **Operations & Admin Portal**: [https://full-stack-project-olpd.vercel.app](https://full-stack-project-olpd.vercel.app)
- **Backend API**: [https://borrowloop.onrender.com](https://borrowloop.onrender.com)
- **OpenAPI / Swagger Docs**: [https://borrowloop.onrender.com/v1/docs](https://borrowloop.onrender.com/v1/docs)

---

## System Architecture

BorrowLoop is structured as an npm-workspaces monorepo separating customer-facing apps, internal operations, synchronous APIs, and asynchronous background workers.

```mermaid
flowchart TB
    subgraph Clients["Client Layer (Vercel)"]
        UserApp["Web App (apps/web)\nReact 18 • Vite • Tailwind CSS • Clerk • Vercel Analytics"]
        AdminPortal["Operations Portal (apps/portal)\nReact 18 • Recharts • Lucide • Vercel Analytics"]
    end

    subgraph Security["Ingress & Protection"]
        Gateway["Helmet • CORS Allowlist • reCAPTCHA v3\nRedis Sliding-Window Rate Limiter"]
    end

    subgraph AppCluster["Application Tier (Node.js 22)"]
        API["Express API Server (apps/api)\nREST Endpoints • OpenAPI • Validation"]
        Sockets["Socket.IO Server\nRedis Pub/Sub Adapter"]
        Worker["BullMQ Worker (apps/worker)\nOutbox Dispatcher & Scheduled Sweepers"]
    end

    subgraph Data["Data, Cache & Media"]
        Mongo[("MongoDB Replica Set\nACID Transactions • 2dsphere Indexes")]
        Redis[("Redis\nPub/Sub • BullMQ Queues • Query Cache")]
        Cloudinary["Cloudinary CDN\nSigned Direct Uploads"]
    end

    UserApp --> Gateway
    AdminPortal --> Gateway
    Gateway --> API
    Gateway --> Sockets
    API --> Mongo
    API --> Redis
    Sockets --> Redis
    Worker --> Mongo
    Worker --> Redis
    API --> Cloudinary
```

---

## Core Capabilities

- **Double-Entry Financial Ledger & ACID Escrow**: All monetary values are stored as **integers in paise** (₹1.00 = 100 paise) and flow exclusively through the append-only ledger inside MongoDB multi-document transactions with `Idempotency-Key` enforcement.
- **Atomic Availability & Date Locking**: `BookingDateLock` enforces a unique compound index on `(itemId, date)` inside booking transactions to prevent double-booking under concurrent requests.
- **Rotating QR Handovers**: Pickup and return handovers use time-rotating QR verification, condition photo uploads, and automatic deposit settlement.
- **Geospatial Discovery & Privacy**: MongoDB `2dsphere` queries, Google Maps interactive pin/area pickers, and Nominatim geocoding power neighborhood discovery while exposing only approximate distance bands to other users.
- **Real-Time Messaging & Notifications**: Socket.IO with `@socket.io/redis-adapter` delivers live booking chat, handover updates, and notifications across horizontally scaled instances, backed by a BullMQ transactional outbox worker.
- **Care & Admin Operations Portal**: Dedicated staff workspace (`apps/portal`) for dispute triage and settlement, content moderation, user trust/strike management, ledger reconciliation, and Recharts analytics.
- **Security & Bot Protection**: Clerk passwordless Email OTP & Google OAuth on Web, JWT refresh rotation for API/Portal sessions, Google reCAPTCHA v3 verification across Web, Portal, and API mutations, Zod schema validation, and Pino log redaction.
- **Media & Observability**: Signed direct image uploads to Cloudinary CDN, interactive Swagger/OpenAPI docs at `/v1/docs`, and Vercel Web Analytics enabled across both Web and Portal.

---

## Data Model Overview

```mermaid
erDiagram
    USERS ||--o{ COMMUNITIES : "joins / manages"
    USERS ||--o{ ITEMS : "owns / lends"
    USERS ||--o{ BOOKINGS : "borrows"
    USERS ||--|| WALLETS : "owns"
    WALLETS ||--o{ LEDGER_ENTRIES : "journaled by"
    ITEMS ||--o{ BOOKINGS : "reserved for dates"
    BOOKINGS ||--o| DISPUTES : "escalates to"
    BOOKINGS ||--o| RATINGS : "blind rated by"
    BOOKINGS ||--o{ BOOKING_DATE_LOCKS : "locks calendar"
```

### Zero-Sum Ledger Invariant

$$\sum \text{Credits} - \sum \text{Debits} = 0$$

$$\text{Wallet.availablePaise} + \text{Wallet.frozenPaise} = \sum \text{LedgerEntries}$$

---

## Repository Structure

```text
borrowloop/
├── apps/
│   ├── web/               # Customer SPA (React 18, Vite, Tailwind CSS, Clerk, Google Maps)
│   ├── portal/            # Care Agent & Admin Portal (React 18, Vite, Recharts)
│   ├── api/               # Express REST API, Swagger UI, Socket.IO & reCAPTCHA middleware
│   └── worker/            # BullMQ background jobs, outbox dispatcher & sweepers
├── packages/
│   ├── shared/            # Business config, Zod schemas, money/state-machine utilities
│   └── server-core/       # Shared Mongoose models, ledger service & database helpers
├── docs/                  # Architecture, API spec, database schema, security & deployment docs
└── scripts/               # Local replica-set DB runner, dev seeding & invariant checks
```

---

## Local Development

### Prerequisites

- **Node.js** `v22.x` or newer
- **npm** `v10.x` or newer
- **MongoDB** (Atlas Replica Set or built-in local replica set via `npm run dev:db`)
- **Redis** (Upstash or local Redis instance)

### 1. Install Dependencies

```bash
git clone https://github.com/Devam759/Full-Stack-Project.git
cd Full-Stack-Project
npm install
```

### 2. Configure Environment Variables

Copy the `.env.example` templates into each workspace and fill in your credentials:

```bash
cp apps/api/.env.example apps/api/.env
cp apps/worker/.env.example apps/worker/.env
cp apps/web/.env.example apps/web/.env
cp apps/portal/.env.example apps/portal/.env
```

Key integrations configured via `.env`:

| Workspace             | Variables                                                                                                                                       |
| :-------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/api` & `worker` | `MONGODB_URI`, `REDIS_URL`, `CLERK_SECRET_KEY`, `IMAGE_CLOUD_NAME` / `API_KEY` / `API_SECRET`, `RECAPTCHA_SECRET_KEY`, `GEOCODER_URL`, `SMTP_*` |
| `apps/web`            | `VITE_API_URL`, `VITE_SOCKET_URL`, `VITE_CLERK_PUBLISHABLE_KEY`, `VITE_GOOGLE_MAPS_API_KEY`, `VITE_RECAPTCHA_SITE_KEY`                          |
| `apps/portal`         | `VITE_API_URL`, `VITE_SOCKET_URL`, `VITE_RECAPTCHA_SITE_KEY`                                                                                    |

Key integrations configured via `.env`:

| Workspace             | Variables                                                                                                                                       |
| :-------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/api` & `worker` | `MONGODB_URI`, `REDIS_URL`, `CLERK_SECRET_KEY`, `IMAGE_CLOUD_NAME` / `API_KEY` / `API_SECRET`, `RECAPTCHA_SECRET_KEY`, `GEOCODER_URL`, `SMTP_*` |
| `apps/web`            | `VITE_API_URL`, `VITE_SOCKET_URL`, `VITE_CLERK_PUBLISHABLE_KEY`, `VITE_GOOGLE_MAPS_API_KEY`, `VITE_RECAPTCHA_SITE_KEY`                          |
| `apps/portal`         | `VITE_API_URL`, `VITE_SOCKET_URL`, `VITE_RECAPTCHA_SITE_KEY`                                                                                    |

### 3. Start Local MongoDB Replica Set (Optional)

If you are not connecting to MongoDB Atlas, start the local in-memory replica set with transaction support:

```bash
npm run dev:db
```

### 4. Run Services

Start API, Worker, Web, and Portal concurrently:

```bash
npm run dev
```

Or run individual workspaces:

```bash
npm run dev:api     # Express API & Swagger Docs on http://localhost:4000
npm run dev:web     # Web App on http://localhost:5173
npm run dev:portal  # Operations Portal on http://localhost:5174
npm run dev:worker  # BullMQ background worker
```

---

## Testing & Quality Checks

```bash
# Run full test suite (Vitest)
npm test

# Lint all workspaces
npm run lint

# Check formatting (Prettier)
npm run format:check

# Build all frontend applications
npm run build
```

---

## Documentation

- [Product Requirements](docs/PRD.md)
- [System Architecture](docs/ARCHITECTURE.md)
- [API Specification](docs/API_SPEC.md)
- [Database Schema](docs/DATABASE_SCHEMA.md)
- [Wallet & Payments](docs/WALLET_AND_PAYMENTS.md)
- [Security Architecture](docs/SECURITY.md)
- [Deployment Guide](docs/DEPLOYMENT.md)
