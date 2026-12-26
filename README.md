# UniMQ

UniMQ is a local-first MQTT workbench for developers, IoT engineers, and operators who need to inspect broker traffic, and validate publishes. The product targets Windows, macOS, and Linux. The runnable project today is a local Next.js web workbench with a Hono API, MQTT.js, and SQLite.

## Product requirements

**Baseline:** PRD v1.0, proposed for approval. Preserve the feature and acceptance IDs in this README when updating it. The full PRD governs requirement classifications, acceptance criteria, and open decisions. [Full product requirements](PRD_UniMQ/UniMQ_PRD_v1.0.md)

### Core workflow

Save a broker profile → connect → subscribe → receive messages → explore topics → inspect and copy payloads → publish.

Operators can work with multiple independent broker connections. Each action and result must stay scoped to the intended broker profile and topic. The broker enforces publish and subscribe permissions.

### Core release scope

P0 covers critical correctness and security. P1 completes the core desktop release.

| ID | Priority | Requirement | Current implementation |
| --- | --- | --- | --- |
| F01 | P0 | Manage broker profiles and independent connection lifecycles for MQTT 3.1.1 and 5.0 over TCP, TLS, WS, and WSS. | Save & Connect uses the committed profile revision. The local app supports versioned profile import, independent connection controls, opt-in reconnect, and session resume. |
| F02 | P0 | Authenticate securely with verified TLS, custom CA file import, mutual TLS, and secure credential storage. | Verified TLS and PEM or DER CA import. Saved passwords use the OS credential store in the local workbench. Client certificate inputs are session-only. Full native mTLS qualification remains open. |
| F03 | P0 | Add and remove wildcard subscriptions with QoS and broker-confirmed status. | Live wildcard filters with QoS and broker outcomes. Desired filters restore after connection, with broker-confirmed subscription state preserved for recognized resumed sessions. |
| F04 | P0 | Explore a live, searchable topic hierarchy scoped to each broker profile. | Workbench groups slash-separated topics, highlights incoming activity and shows the latest payload for each observed topic. |
| F05 | P0 | Inspect structured payloads safely and provide a raw fallback. | Workbench shows the latest payload preview, with JSON formatting and profile-scoped JSON schema validation. |
| F06 | P0 | Copy payloads, selected values or branches, and topic information in the appropriate format. | Workbench copies topic paths and latest payload previews. The API offers JSON Pointer and bounded JSONPath extraction from available live payloads. |
| F07 | P0 | Publish to an explicit broker and topic, with templates, validation, and protocol-accurate outcomes. | Explicit publishing, templates with MQTT 5 properties, retained-clear confirmation in the composer, and idempotent request IDs with tracked outcomes. |
| F11 | P1 | Persist profiles, workspaces, settings, and preferences. Restore state safely on restart. | Saved workspace membership and selection, theme, and profiles. Explicit connection after restart. |
| F13 | P1 | Provide accessible keyboard workflows and native distribution for Windows, macOS, and Linux. | Responsive pages, keyboard navigation, themes, and configurable shortcuts. Native packaging remains open. |

The tech stack also proposes a browser companion with direct WSS connections, and an in-memory live topic tree. Its release timing, supported browsers, and approved broker origins remain open. [Deployment and capability matrix](PRD_UniMQ/TECH_STACK.md#1-deployment-model)

### Removed automation features

| ID | Former priority | Feature | Former acceptance workflow |
| --- | --- | --- | --- |
| F14 | P2 | Embedded MQTT broker | E2E-02 |
| F15 | P2 | Message queues | E2E-03 |
| F16 | P2 | Conditional rule engine | E2E-03 |
| F17 | P2 | Delayed and scheduled publishing | E2E-04 |

The versioned PRD records the former automation scope. Existing SQLite databases retain their historical records.

### Out of scope

Cloud sync, hosted broker services, multi-tenancy, application accounts, remote administration, device provisioning, and unrestricted scripting are outside the baseline scope. [Full scope and requirement classifications](PRD_UniMQ/UniMQ_PRD_v1.0.md#2-scope-and-requirement-convention)

### Release acceptance

Formal release acceptance remains open. Local broker checks exercise independent QoS 1 delivery, binary fidelity, wildcard subscriptions, reconnect, session resume and custom CA TLS/WSS. Release acceptance also requires the approved broker, protocol, workload and platform matrix. [Full E2E matrix](PRD_UniMQ/UniMQ_PRD_v1.0.md#7-end-to-end-business-workflows-and-release-acceptance)

| ID | Required evidence |
| --- | --- |
| E2E-01 | Connect with the saved profile, confirm the subscription result, publish, and verify the received bytes independently. |
| E2E-08 | Restore saved workspaces, profiles and settings without showing stale connections or sending unintended publishes. |
| E2E-09 | Publish to the exact topic selected under the intended profile and verify receipt independently. |

E2E-S01–S08 cover TLS and credential handling, concurrent profile isolation, safe payload processing, storage failures and recovery, load and capacity limits, redaction, reconnect semantics, and native platform behavior. Release readiness also requires approved performance budgets, compatibility and installation evidence, and security review. [Release quality gates](PRD_UniMQ/UniMQ_PRD_v1.0.md#112-release-quality-gates)

### Delivery and open decisions

1. Establish secure broker connections, profile identity, and connection isolation.
2. Deliver the live workbench with subscriptions, inspection, copy, and publish.
3. Complete workspace state restoration and desktop distribution.

The PRD tracks open decisions on TLS and certificate support, credential and data recovery, MQTT sessions and publishing, capacity, parsing, workspaces, distribution, and later modules. [Decision register](PRD_UniMQ/UniMQ_PRD_v1.0.md#122-decisions-requiring-confirmation)

## Run the local workbench

Use Node.js 24 or newer. From the repository root, run these commands.

```bash
cd unimq-app
npm ci
npm run dev
```

The web server initializes or verifies its local SQLite database at startup. Open the workbench at `http://127.0.0.1:3000`. The default development database is `unimq-app/.data/unimq.sqlite`. [Application setup and SQLite configuration](unimq-app/README.md#local-sqlite-and-api)

From `unimq-app/`, run `npm run build:desktop` on each target operating system to build the macOS, Windows, and Linux installers locally, or use `npm run desktop:all` with native SSH builders to collect all installers in one run. [Desktop setup](unimq-app/README.md#build-the-desktop-app)

From `unimq-app/`, run `npm run db:test`, `npm run api:test`, `npm run api:e2e`, `npm run typecheck`, and `npm run lint`. The broker suite exercises the workbench against a disposable loopback broker and independent MQTT clients. [Application verification](unimq-app/README.md#verification)

## Project documents

| Document | Purpose |
| --- | --- |
| [Product requirements](PRD_UniMQ/UniMQ_PRD_v1.0.md) | Full requirements, priorities, acceptance criteria, and product decisions |
| [PRD feature status](tasks/status.md) | Implemented capabilities, pending requirements, and acceptance evidence |
| [Implementation plan](tasks/plan.md) and [task checklist](tasks/todo.md) | Delivery order, dependencies, and verification criteria |
| [Source requirements](PRD_UniMQ/UniMQ_Requirements.md) | Original workflows and product brief |
| [System architecture](PRD_UniMQ/UniMQ_System_Architecture_v1.0.md) | Runtime boundaries, data ownership, and verification strategy |
| [Technology stack](PRD_UniMQ/TECH_STACK.md) | Current implementation, target platforms, and technology selections |
| [Design specification](PRD_UniMQ/DESIGN.md) | Screen behavior, accessibility, and interaction requirements |
