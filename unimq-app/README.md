# UniMQ local web workbench

The Next.js App Router serves the workbench and mounts the Hono API under `/api`. Pages use the design tokens in [global CSS](app/globals.css). The SQL migration owns the schema and its constraints. [Project requirements](../README.md)

## Run locally

Use Node.js 24 or newer. From this directory, run:

```bash
npm ci
npm run db:init
npm run dev
```

Open [Connections](http://127.0.0.1:3000/connections), save a broker profile, and connect from its detail page. Open the workbench from that page to subscribe, inspect, and publish. History, Exports, Diagnostics, and Settings each have their own App Router page.

The Node server binds to loopback by default. Use one server process per database. Set `UNIMQ_BROKER_ENDPOINTS` in `.env.local` to a comma-separated list of `host:port` entries for brokers beyond the literal loopback addresses. For example, `UNIMQ_BROKER_ENDPOINTS=mqtt.example.com:8883`. A plaintext connection requires explicit confirmation and accepts no credentials. Keep the web runtime on the local machine.

## Local SQLite and API

`UNIMQ_DB_PATH` selects the database and defaults to `.data/unimq.sqlite`. Relative paths resolve from the app directory. `npm run db:init` initializes migration 001 or verifies an existing database without resetting it. This runtime uses unencrypted development SQLite. Public CA certificates imported from PEM or DER are stored with a profile. MQTT passwords and mTLS credentials are supplied for each connection and held in memory. [Migration 001](app/database/UniMQ_Schema_v1.0.sql)

| API resource | Operations |
| --- | --- |
| `/api/health` | SQLite readiness and schema version |
| `/api/profiles` and `/api/profiles/:profileId` | List, create, read, update, and archive broker profiles |
| `/api/profiles/import`, `/api/profiles/:profileId/backup`, `/duplicate` | Import, export, and duplicate versioned configuration. Backups omit broker passwords and private keys. Import and duplicate create fresh client IDs. |
| `/api/profiles/:profileId/connect`, `/connection` | Connect and disconnect |
| `/api/profiles/:profileId/subscriptions` | List, add, replace, or remove subscription intents. Save and apply sets with `/subscription-presets`. |
| `/api/profiles/:profileId/topics`, `/topic-pins` | Browse topics, copy a branch with bounded latest retained payloads, show retained activity, and manage pins or favorites |
| `/api/profiles/:profileId/publishes`, `/templates` | Publish with a client-generated request ID and manage publish templates |
| `/api/profiles/:profileId/history`, `/searches` | Read and filter retained history, clear ordinary history, save searches, inspect a message, pin, and replay. Use RE2 regex or JSON Pointer scalar filters, extract JSON values with Pointer or bounded JSONPath, and change per-profile limits with `/retention`. |
| `/api/profiles/:profileId/schemas` | Store or inspect JSON shape schemas. Retained messages expose inference and validation routes. |
| `/api/profiles/:profileId/export`, `/stream` | Bounded JSON, NDJSON, or CSV snapshot and live incoming NDJSON capture |
| `/api/workspaces`, `/settings`, `/diagnostics` | Saved workspace membership, theme and shortcut preferences, connection outcomes, and capture gaps. `/api/diagnostics/report` serves a redacted report. |

Snapshot exports accept the history query parameters plus `format=json|ndjson|csv`. Exports preserve payload bytes as Base64. Use the message's raw download for the original binary file. Use another page when the response includes an `X-UniMQ-Next-Before` cursor. Live exports write matching incoming messages and emit an end record with the count when the server closes the stream. The browser can stream to a selected file, rotate complete records into 8, 32, or 64 MiB files where directory access is supported, or download a capture bounded to 16 MiB. A failed segment leaves earlier completed segments available. The Exports page can inspect an interrupted NDJSON segment and download the intact prefix without modifying the original.

Profiles default to clean MQTT sessions and explicit connect. A profile can opt in to persistent sessions and up to five reconnect attempts on transient failures. With persistence enabled, MQTT 5 requests a one-hour session expiry. The runtime restores desired subscriptions and never retries an ambiguous publish automatically. Per-profile memory-only history, automatic capture resume, desktop packaging, vault-backed credentials, encrypted storage, and full protocol and platform qualification remain open. Embedded broker, queues, rules, and scheduler remain gated. [Release acceptance](../PRD_UniMQ/UniMQ_PRD_v1.0.md#7-end-to-end-business-workflows-and-release-acceptance)

## Verification

```bash
npm run db:test
npm run api:test
npm run typecheck
npm run lint
npm run build
```

Use `npm run start` to run the production build locally. The Hono CLI can inspect or exercise the API without starting Next.js. Pass `--external better-sqlite3` so the checker can load the native SQLite binding.
