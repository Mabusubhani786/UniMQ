# UniMQ

UniMQ is a local-first MQTT workbench for developers, IoT engineers, and operators who need to inspect broker traffic, validate publishes, and retain evidence for troubleshooting. The product targets Windows, macOS, and Linux. The runnable project today is a local Next.js web workbench with a Hono API, MQTT.js, and SQLite.

## Product requirements

**Baseline:** PRD v1.0, proposed for approval. Preserve the feature and acceptance IDs in this README when updating it. The full PRD governs requirement classifications, acceptance criteria, and open decisions. [Full product requirements](PRD_UniMQ/UniMQ_PRD_v1.0.md)

### Core workflow

Save a broker profile → connect → subscribe → receive messages → explore topics → inspect and copy payloads → publish or replay → search history → export.

Operators can work with multiple independent broker connections. Each action and result must stay scoped to the intended broker profile and topic. The broker enforces publish and subscribe permissions.

### Core release scope

P0 covers critical correctness and security. P1 completes the core desktop release.

| ID | Priority | Requirement | Current implementation |
| --- | --- | --- | --- |
| F01 | P0 | Manage broker profiles and independent connection lifecycles for MQTT 3.1.1 and 5.0 over TCP, TLS, WS, and WSS. | Saved and duplicate profiles, versioned safe import and export, independent connection controls, opt-in reconnect, and session resume. MQTT 3.1.1 session resume and TCP, TLS, and WSS exercised locally. |
| F02 | P0 | Authenticate securely with verified TLS, custom CA file import, mutual TLS, and secure credential storage. | Verified TLS and PEM or DER CA import. Session-only password and mTLS inputs. OS vault integration and full mTLS qualification remain open. |
| F03 | P0 | Add and remove wildcard subscriptions with QoS and broker-confirmed status. | Live wildcard filters with QoS and broker outcomes. Desired filters restore after connection, with broker-confirmed subscription state preserved for recognized resumed sessions. |
| F04 | P0 | Explore a live, searchable topic hierarchy scoped to each broker profile. | Live profile-scoped hierarchy and topic pin and favorite endpoints. Concrete topics show observed counts, last-seen time, and a five-minute-bucket view of retained activity. |
| F05 | P0 | Inspect structured payloads safely, preserve original bytes, and provide a raw fallback. | Bounded JSON, XML, YAML, and CSV views, byte comparison, JSON Pointer extraction, and lossless raw and encoded views. Profile-scoped JSON shape inference, saved schemas, and validation. |
| F06 | P0 | Copy payloads, selected values or branches, and topic information in the appropriate format. | Browser clipboard for topic paths, selected payload text, and binary-safe representations. Versioned branch preview includes bounded latest retained payloads. JSONPath supports property names, indexes, and wildcards within a bounded, data-only subset. |
| F07 | P0 | Publish and replay to an explicit broker and topic, with templates, validation, and protocol-accurate outcomes. | Explicit publish and editable replay, templates with MQTT 5 properties, retained-clear confirmation in the composer, and idempotent request IDs with tracked outcomes. |
| F08 | P1 | Retain bounded history with independent message pins. | SQLite history bounded by per-topic, profile, and global quotas, with independently persisted pins. A per-profile memory-only mode remains open. |
| F09 | P1 | Search retained messages using scoped topic, metadata, and payload filters. | Scoped search, exact JSON Pointer value filters, saved filters, and cursor pagination. RE2 regex matching uses bounded candidate windows and payload limits. |
| F10 | P1 | Export selected messages and stream live records to files with progress and recovery. | Bounded JSON, NDJSON, and CSV snapshots, raw-byte download, and live browser NDJSON with optional size-based rotation and completed-file accounting. An interrupted NDJSON file can be inspected and its intact prefix downloaded as a new file. |
| F11 | P1 | Persist profiles, workspaces, settings, and eligible history. Restore state safely on restart. | Saved workspace membership, theme, profiles, and retained history. Explicit connection after restart. |
| F12 | P1 | Surface connection health, throughput, capture gaps, and actionable diagnostics. | Connection outcomes, capture gaps, rolling one-minute traffic counts, and a bounded seven-day redacted diagnostic report. |
| F13 | P1 | Provide accessible keyboard workflows and native distribution for Windows, macOS, and Linux. | Responsive pages, keyboard navigation, themes, and configurable shortcuts. Native packaging remains open. |

The tech stack also proposes a browser companion with direct WSS connections, bounded session history, and snapshot downloads. Its release timing, supported browsers, and approved broker origins remain open. [Deployment and capability matrix](PRD_UniMQ/TECH_STACK.md#1-deployment-model)

### Later and out of scope

| ID | Priority | Later capability | Acceptance workflow |
| --- | --- | --- | --- |
| F14 | P2 | Embedded MQTT broker | E2E-02 |
| F15 | P2 | Message queues | E2E-03 |
| F16 | P2 | Conditional rule engine | E2E-03 |
| F17 | P2 | Delayed and scheduled publishing | E2E-04 |

Cloud sync, hosted broker services, multi-tenancy, application accounts, remote administration, device provisioning, and unrestricted scripting are outside the baseline scope. [Full scope and requirement classifications](PRD_UniMQ/UniMQ_PRD_v1.0.md#2-scope-and-requirement-convention)

### Release acceptance

Formal release acceptance remains open. Local broker checks exercise independent QoS 1 delivery, binary fidelity, wildcard subscriptions, 50-of-60 retention, search isolation, reconnect, session resume, and custom CA TLS/WSS. MQTT 5 packet checks cover session options and idempotent QoS 1 replay with the remaining expiry. Chrome checks exercise the workbench, topic activity, JSONPath, regex search, export recovery, and redacted diagnostics. Release acceptance also requires the approved broker, protocol, workload, and platform matrix. [Full E2E matrix](PRD_UniMQ/UniMQ_PRD_v1.0.md#7-end-to-end-business-workflows-and-release-acceptance)

| ID | Required evidence |
| --- | --- |
| E2E-01 | Connect with the saved profile, confirm the subscription result, publish, and verify the received bytes independently. |
| E2E-05 | Retain the latest 50 of 60 messages with exact payload bytes under the example per-topic policy. |
| E2E-06 | Stream matching live records as complete NDJSON lines, then stop and report the record count. |
| E2E-07 | Query persisted history by topic and payload with stable pagination and broker-profile isolation. |
| E2E-08 | Restore saved state and eligible history without showing stale connections or sending unintended publishes. |
| E2E-09 | Publish to the exact topic selected under the intended profile and verify receipt independently. |

E2E-S01–S08 cover TLS and credential handling, concurrent profile isolation, safe payload processing, storage failures and recovery, load and capture gaps, redaction, reconnect semantics, and native platform behavior. Release readiness also requires approved performance budgets, compatibility and installation evidence, and security review. [Release quality gates](PRD_UniMQ/UniMQ_PRD_v1.0.md#112-release-quality-gates)

### Delivery and open decisions

1. Establish secure broker connections, profile identity, and connection isolation.
2. Deliver the live workbench with subscriptions, inspection, copy, and publish or replay.
3. Complete bounded history, persisted search and state, export, diagnostics, and desktop distribution.
4. Evaluate the embedded broker, queues, rules, and scheduler after their product policies are approved.

The PRD tracks open decisions on TLS and certificate support, credential and data recovery, MQTT session and publish behavior, retention and capacity, parsing and search, export and workspace behavior, distribution, and later modules under Q01–Q15. [Decision register](PRD_UniMQ/UniMQ_PRD_v1.0.md#122-decisions-requiring-confirmation)

## Run the local workbench

Use Node.js 24 or newer. From the repository root, run these commands.

```bash
cd unimq-app
npm ci
npm run db:init
npm run dev
```

Open [the workbench](http://localhost:3000) and [the readiness endpoint](http://localhost:3000/api/health). The endpoint returns HTTP 200 for an initialized database or HTTP 503 if the database is unavailable. The default development database is `unimq-app/.data/unimq.sqlite`. [Application setup and SQLite configuration](unimq-app/README.md#local-sqlite-and-api)

From `unimq-app/`, run `npm run db:test`, `npm run api:test`, `npm run typecheck`, and `npm run lint`. The checked-in database tests cover initialization, data preservation, and readiness responses. [Database tests](unimq-app/scripts/database.test.ts)

## Project documents

| Document | Purpose |
| --- | --- |
| [Product requirements](PRD_UniMQ/UniMQ_PRD_v1.0.md) | Full requirements, priorities, acceptance criteria, and product decisions |
| [Pending work](PENDING.md) | Open features, implementation tasks, product decisions, and release evidence |
| [Source requirements](PRD_UniMQ/UniMQ_Requirements.md) | Original workflows and product brief |
| [System architecture](PRD_UniMQ/UniMQ_System_Architecture_v1.0.md) | Runtime boundaries, data ownership, and verification strategy |
| [Technology stack](PRD_UniMQ/TECH_STACK.md) | Current implementation, target platforms, and technology selections |
| [Design specification](PRD_UniMQ/DESIGN.md) | Screen behavior, accessibility, and interaction requirements |
