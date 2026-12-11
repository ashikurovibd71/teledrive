# TeleVault

**TeleVault** is a self-hosted personal photo backup and Android automation platform that stores your photos in a private Telegram channel through a modern web dashboard, a NestJS API, and a resilient BullMQ background worker.

## Architecture Overview

```
┌─────────────────────────┐       HTTPS / Multipart       ┌──────────────────────┐
│  Android (MacroDroid /  │ ────────────────────────────▶ │   Nginx Reverse      │
│  Tasker)  [X-Device-Key]│                               │   Proxy (80 / 443)   │
└─────────────────────────┘                               └──────────┬───────────┘
                                                                     │
┌─────────────────────────┐       HTTPS / Cookie + CSRF              ▼
│  Next.js 15 Dashboard   │ ◀────────────────────────────────────────┤
│  (App Router, Tailwind) │                                          │
└─────────────────────────┘                               ┌──────────▼───────────┐
                                                          │   NestJS API (:4000) │
                                                          │   Disk Multer + SHA  │
                                                          └────┬───────────┬─────┘
                                                               │           │
                                                      ┌────────▼──┐   ┌────▼────────┐
                                                      │ PostgreSQL│   │ Redis +     │
                                                      │ (Prisma)  │   │ BullMQ      │
                                                      └───────────┘   └────┬────────┘
                                                                           │
                                                          ┌────────────────▼──────┐
                                                          │  Standalone Worker    │
                                                          │  (sendDocument/Photo) │
                                                          └────────┬──────────────┘
                                                                   │
                                                          ┌────────▼──────────────┐
                                                          │  Telegram Bot API     │
                                                          │  Private Channel      │
                                                          └───────────────────────┘
```

### Key Architectural Decisions

- **Streamed/Disk-Buffered Uploads**: Multer writes incoming multipart files directly to a bounded temporary directory (`UPLOAD_TEMP_DIR`) and computes SHA-256 hashes via Node streams (`fs.createReadStream`), preventing unbounded memory spikes.
- **Confirmed Delivery Before Cleanup**: Temporary files are deleted **only after** Telegram confirms receipt and returns a `message_id`. An hourly BullMQ cleanup job removes orphaned or expired temporary files.
- **Encrypted Bot Credentials & Zero Exposure**: Telegram bot tokens are encrypted at rest with AES-256-GCM (`APP_ENCRYPTION_KEY`) and are never returned in API responses or frontend URLs. Photo Library previews are proxied through `/api/v1/uploads/:id/preview` by the authenticated backend.
- **External Android Automation (No Native App)**: Web browsers cannot continuously monitor Android Gallery folders in the background. TeleVault provides `/api/v1/uploads/automatic` authenticated with hashed `X-Device-Key` tokens, idempotency keys, and per-device daily quotas for MacroDroid and Tasker.

## Repository Structure

```text
televault/
  apps/
    web/                 # Next.js 15 App Router dashboard
    api/                 # NestJS 11 API + BullMQ worker + Prisma ORM
  packages/
    shared/              # Shared TypeScript DTOs, Zod schemas, magic-byte validation
  infrastructure/
    nginx/               # Nginx reverse proxy & TLS/Certbot templates
    scripts/             # PostgreSQL backup & restore scripts
  docs/                  # API, Telegram, Android Automation & VPS guides
  docker-compose.yml
  pnpm-workspace.yaml
  .env.example
```

## Local Development Setup

### Prerequisites

- Node.js `>= 20`
- pnpm `>= 9`
- PostgreSQL `>= 15`
- Redis `>= 7`

### 1. Configure Environment

```bash
cp .env.example .env
cp .env.example apps/api/.env
# Edit DATABASE_URL, REDIS_HOST, and secrets in .env
```

### 2. Install Dependencies & Run Migrations

```bash
pnpm install
pnpm --filter @televault/shared build
pnpm prisma:generate
pnpm --filter @televault/api prisma:migrate -- --name init
```

### 3. Start Services

```bash
# Terminal 1: NestJS API (with embedded worker enabled by default in dev)
pnpm dev:api

# Terminal 2: Next.js Dashboard
pnpm dev:web
```

Open `http://localhost:3000` and register your account.

## Running Tests

```bash
# Unit tests across shared, API, and web packages
pnpm test

# End-to-end API integration tests (requires running PostgreSQL and Redis; mocks Telegram HTTP)
pnpm test:e2e
```

## Documentation

- [Telegram Bot & Channel Setup](docs/TELEGRAM_SETUP.md)
- [Android Automation (MacroDroid & Tasker)](docs/ANDROID_AUTOMATION.md)
- [REST API Reference](docs/API.md)
- [Ubuntu VPS & Docker Deployment Guide](docs/VPS_DEPLOYMENT.md)
