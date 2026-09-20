# UniMQ – Comprehensive Project Overview & Requirements Document

**Version:** 1.0 (Consolidated)  
**Date:** 2026-08-26  
**Status:** Final

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Business Requirements](#2-business-requirements)
3. [Target Users & Stakeholders](#3-target-users--stakeholders)
4. [Technology Stack (Technology_Stack_PRD.md)](#4-technology-stack)
5. [Module Architecture](#5-module-architecture)
6. [Functional Requirements – All Features (E2E)](#6-functional-requirements--all-features-e2e)
7. [End-to-End Workflows (E2E-1 through E2E-9)](#7-end-to-end-workflows-e2e-1-through-e2e-9)
8. [Non-Functional Requirements](#8-non-functional-requirements)
9. [Data Model](#9-data-model)
10. [UI/UX Requirements](#10-uiux-requirements)
11. [Security & Privacy](#11-security--privacy)
12. [Persistence & Storage](#12-persistence--storage)
13. [Business Rules](#13-business-rules)
14. [User Flows / Workflows](#14-user-flows--workflows)
15. [Feature-Priority Matrix (MVP vs Post-MVP)](#15-feature-priority-matrix-mvp-vs-post-mvp)
16. [Open Questions](#16-open-questions)
17. [Acceptance Criteria Summary](#17-acceptance-criteria-summary)
18. [References](#18-references)

---

## 1. Executive Summary

**UniMQ** is a lightweight, cross-platform desktop application that integrates:

- A full-featured **MQTT client** (supports MQTT 3.1.1 and 5.0)
- An **embedded MQTT broker**
- A **message queue system** (exchanges, queues, bindings, TTL, DLQ)
- A **job queue system** (delayed, priority, retries, dependencies, built-in workers)
- A **routing & rule engine** (source-condition-action rules between all components)
- A unified **visual management interface** (dashboard, topic tree, message viewer, queue/job dashboards, settings)

The goal is to provide a single, offline-first workbench for developers, IoT engineers, and system administrators to debug MQTT connections, run local brokers, simulate message/job queues, and manage routing – all without cloud dependencies and with minimal resource usage.

**Key Differentiators:**

- Unified interface across MQTT, broker, message queue, job queue
- Real-time visual management with dashboards, topic trees, message viewer
- Dynamic topic population (click any topic anywhere → auto-fill publish panel)
- Bounded message history (configurable N, default 50) with optional persistence
- Live JSON export (NDJSON) with real-time appending
- Topic/payload search across stored messages
- Rule engine for routing between MQTT, queues, and jobs
- All configuration persisted locally in SQLite

---

## 2. Business Requirements

### 2.1 Problem Statement

Developers and IoT engineers currently rely on multiple, disconnected tools for:

- Debugging MQTT connections and traffic
- Running a local MQTT broker
- Implementing message queues and job processing

This fragmentation leads to:

- High cognitive load and tool-switching overhead
- Inconsistent visibility across components
- Increased system resource usage from running multiple applications
- Complexity in setting up and managing local messaging infrastructure

### 2.2 Business Goals

| Goal | Description |
|------|-------------|
| Reduce tool fragmentation | One application for MQTT client, broker, message queue, job queue |
| Lightweight footprint | Small binary (<15 MB installer), low memory (<100 MB idle), low CPU (<1% idle) |
| Offline first | All data stored locally; no mandatory cloud dependency |
| High performance | ≥10,000 MQTT messages/sec in broker mode; ≥5,000 msg/sec client; ≥2,000 msg/sec message queue; ≥100 jobs/sec job queue |
| Ease of use | Intuitive GUI for beginners and advanced users |
| Extensibility | Modular architecture allowing future plugins and optional high-performance backend storage |

### 2.3 Success Criteria

- Connect to external MQTT broker and publish/subscribe with QoS 0/1/2
- Run an embedded MQTT broker on the local machine
- Create message queues and route MQTT messages to them
- Schedule delayed jobs with retries and priorities
- Store and review the last N messages per topic (default 50, range 10-500)
- Export live MQTT traffic to a JSON file (NDJSON) and stop at will
- Search stored messages by topic pattern and payload content
- Quickly publish to a topic by simply clicking on it anywhere in the UI (dynamic topic populate)
- All features accessible through GUI, without editing configuration files manually
- Application starts quickly and remains responsive under load

---

## 3. Target Users & Stakeholders

### Primary Users

| User Type | Description |
|-----------|-------------|
| IoT developers | Testing and debugging MQTT devices |
| Backend engineers | Simulating message queues and job processing locally |
| System administrators | Monitoring and managing local brokers and queues |
| Hobbyists & educators | Learning messaging concepts |

### Stakeholders

- Product Owner / Client Representative
- Development Team (frontend, backend, QA)
- End-users (community feedback)

---

## 4. Technology Stack

### 4.1 Desktop Framework

| Component | Technology | Version | Notes |
|-----------|------------|---------|-------|
| Desktop Shell | **Tauri** | 2.x (latest stable) | Rust backend + system webview (WebView2 on Windows, WKWebView on macOS, WebKitGTK on Linux) |
| Installer Target | — | — | <15 MB installer size requirement |

### 4.2 Frontend

| Component | Technology | Version | Notes |
|-----------|------------|---------|-------|
| UI Framework | **Next.js** (React) | React 18+ | Static export mode; all pages client-side rendered |
| Language | **TypeScript** | 5.x | Type safety; shared types for IPC |
| Component System (Base) | **shadcn/ui** | Latest | Base accessible components for all functional UI (buttons, dialogs, tables, forms) |
| Animation Supplement | **reactbits.dev** | — | Used sparingly for animated components (MVP: Orb, CountUp only). Strict rules: never replace shadcn/ui; wrap in local `effects/` components |
| Background Effects | **orbs.jakubantalik.com** | — | Subtle animated background (Orb). Lazy-loaded, non-critical, respects `prefers-reduced-motion`. Optional, off by default or low intensity |
| Styling | **Tailwind CSS** | 3.x (or 4.x if stable) | Dark mode via class strategy; CSS variables for theming |
| State Management | **Zustand** | Latest | UI/session state only; durable state in Rust/SQLite |
| Virtualization | **@tanstack/react-virtual** | Latest | For message lists to handle high throughput |

### 4.3 Backend (Rust via Tauri)

| Component | Technology | Notes |
|-----------|------------|-------|
| Language | **Rust** | Business logic: MQTT client, embedded broker, message queue, job queue, rule engine |
| Async Runtime | **Tokio** | For concurrency, timers, I/O |
| MQTT Client | **rumqttc** | Supports MQTT 3.1.1 and 5.0 |
| Embedded Broker | **rumqttd** | With internal broker abstraction; missing features (e.g., bridging) implemented internally |
| Database | **SQLite** (via rusqlite) | WAL mode, foreign keys, busy_timeout; fixed application-data directory |
| Encryption | **AES-256-GCM** | For passwords, private keys; keys in OS secure storage via `keyring` crate |
| OS Keychain | **keyring** crate | Cross-platform key management |
| File System | Tauri filesystem plugin / `std::fs` | Restricted via Tauri capabilities |
| External Processes | `std::process::Command` | For script/external command job execution |

### 4.4 Communication

| Type | Mechanism |
|------|-----------|
| Frontend ↔ Backend | **Tauri Commands** (IPC) for all operations; **Tauri Events** for real-time updates |
| Frontend ↔ Database | No direct access; all DB operations go through Rust/Tauri commands |

### 4.5 Testing

| Type | Tool |
|------|------|
| Unit Tests (TypeScript) | **Vitest** |
| E2E UI Tests | **Playwright** |
| Rust Tests | `cargo test` |

### 4.6 CI/CD

| Component | Technology |
|-----------|------------|
| Pipeline | **GitHub Actions** |
| Code Signing | macOS: Apple Developer ID + notarization; Windows: Authenticode (only in protected CI release workflows) |

### 4.7 Out of Scope (Technology)

- Backend server or cloud components
- Plugin API (deferred)
- Desktop notifications (deferred)
- Localization infrastructure (English only)
- High-performance backend storage mode (deferred)
- Performance Mode separate from Reduce Motion (deferred)

---

## 5. Module Architecture

### 5.1 Module Overview

| Module | Responsibility |
|--------|----------------|
| **MQTT Client Module** | Connection management, publish/subscribe, history, export, search, LWT, authentication/security |
| **Embedded Broker Module** | Broker lifecycle, listeners, authentication, ACL, $SYS topics, bridging, resource limits, monitoring |
| **Message Queue Module** | Exchanges (direct/topic/fanout/headers), durable/transient queues, bindings, TTL, DLQ, routing rules |
| **Job Queue Module** | Job scheduling, processing, persistence, dependencies, progress tracking, timeouts, rate limiting |
| **Routing & Rule Engine Module** | Source-condition-action rules between MQTT, queues, jobs; real-time evaluation |
| **UI/UX Module** | Dashboard, connection manager, topic tree, message viewer, queue/job dashboards, settings |
| **Persistence & Storage Module** | Local SQLite database for configurations, optional history, durable queues/jobs |
| **Export Module** | Live JSON export functionality (NDJSON) |
| **Security Module** | AES-256-GCM encryption, OS keychain integration |
| **IPC Module** | Tauri Commands for all frontend-backend communication |

### 5.2 UI Component Structure

```
components/
├── ui/           # shadcn/ui (all functional components)
├── analytics/    # Product-specific components
└── effects/      # React Bits / decorative effects (wrapped local components)
    ├── Orb.tsx
    ├── CountUp.tsx
    └── ...
```

**Rule:** React Bits components must be wrapped inside local components in `effects/`. Business logic must never directly import React Bits.

### 5.3 State Management

- **Zustand:** UI/session state (active tab, selected topic, UI preferences, live messages, broker stats, job progress)
- **Rust/Tauri + SQLite:** Durable state (connections, rules, queues, jobs)
- **Tauri Events:** Real-time streaming of live data to Zustand

---

## 6. Functional Requirements – All Features (E2E)

### 6.1 MQTT Client Module

#### FR-1.1: Connection Management

| Requirement | Details |
|-------------|---------|
| **Create profile** | Name (required, unique, max 100 chars), Protocol (mqtt://, mqtts://, ws://, wss://), Host (required), Port (auto-filled based on protocol: 1883/8883/80/443, editable 1-65535), Client ID (auto-generated UUID if empty, max 65535 bytes), MQTT Version (3.1.1 or 5.0), Keep Alive (default 60s, 1-65535), Clean Session (default true), Default QoS (default 0), Default Retain (default false) |
| **Edit profile** | All fields editable; profile name must remain unique |
| **Delete profile** | Confirmation required; if connected, disconnects first; does not affect other active connections |
| **Save profile** | Persisted locally in SQLite Connection table |
| **Test connection (optional)** | Button in profile editor; attempts connection without saving; displays success/failure with error reason |
| **List profiles** | Table: Name, Host:Port, Protocol, Version, Status (icon + text) |
| **Connect/Disconnect** | Per-profile action; status indicator updates |
| **Connection states** | Disconnected, Connecting, Connected, Error (no auto-reconnect in MVP) |

**Profile Editor Tabs:** General, Security, Last Will, Advanced

**Business Rules:**

- Profile name must be unique; duplicate shows error
- When protocol changes, port auto-fills but user may override
- Client ID auto-generation uses UUID or random string; user can modify
- Clean Session = false implies persistent session (must handle session resumption correctly)
- Deleting a profile does not affect active connection; if connected, first disconnects

**Acceptance Criteria:**

- User can create a profile with all required fields and save it
- Profile appears in list
- User can edit and save changes
- User can delete profile; it disappears from list after confirmation
- Test connection with valid broker shows success; invalid shows error
- Connecting with saved profile establishes connection and updates status

#### FR-1.2: Authentication & Security

| Requirement | Details |
|-------------|---------|
| **Username/Password** | Fields in Security tab; if username empty, password ignored; password masked with show/hide toggle; encrypted before storing |
| **TLS Configuration** | Enabled when protocol is mqtts:// or wss:// (or user explicitly enables). Fields: Use TLS checkbox, CA Certificate (file upload PEM or paste, optional if Verify Server Certificate unchecked), Client Certificate (file upload PEM, required for mutual TLS), Private Key (file upload PEM, possibly encrypted, required for mutual TLS), Verify Server Certificate (checkbox, default true), ALPN Protocols (comma-separated, only for MQTT 5.0 + TLS) |
| **Encryption** | Passwords and private keys encrypted (AES-256-GCM) with key from OS secure storage; certificates stored as text (public) or encrypted if private key |
| **Certificate Validation** | If Verify Server Certificate = true, CA cert (or system trust store) validates server certificate chain and hostname; if false, connection proceeds with warning |
| **Mutual TLS** | If client cert and private key provided, client presents them during TLS handshake; if private key encrypted, user must enter passphrase (or store encrypted with master key) |

**Business Rules:**

- If TLS enabled but CA certificate empty and Verify Server Certificate = true → connection fails
- If mutual TLS requested but client cert or key missing → connection fails
- Passwords and private keys never displayed in plaintext after entry
- Export of connection profile excludes password and private key by default

**Acceptance Criteria:**

- User can connect to TLS broker with valid CA cert
- User can connect to broker requiring username/password
- User can connect to broker requiring mutual TLS with client cert and key
- Invalid CA or certificate causes connection failure with clear error
- Stored passwords and private keys are encrypted; plaintext not found in database file

#### FR-1.3: Last Will and Testament (LWT)

| Requirement | Details |
|-------------|---------|
| **Enable LWT** | Checkbox in Last Will tab |
| **Topic** | Required if LWT enabled |
| **Payload** | Text area; format selector: plain text, JSON, hex, base64 |
| **QoS** | 0, 1, 2 (default 0) |
| **Retain** | Boolean (default false) |
| **Will Delay** | Seconds, integer; only visible for MQTT 5 |
| **Content Type** | String (e.g., application/json); only MQTT 5 |

**Behavior:**

- When connection established, if LWT enabled, client sends will message in CONNECT packet
- If client disconnects abnormally (network drop, not clean disconnect), broker publishes will message
- If user disconnects cleanly from UI, will message is not published (standard MQTT behavior)

**Business Rules:**

- Will can only be enabled if topic is non-empty
- Will delay and content type only applicable to MQTT 5; if MQTT version is 3.1.1, these fields are hidden/disabled
- Retain defaults to false; QoS defaults to 0

**Acceptance Criteria:**

- User configures LWT and connects; broker receives will settings
- Abrupt network disconnection causes broker to publish will message (verified with external broker)
- Clean disconnect does not publish will

#### FR-1.4: Publish / Subscribe

**Publish Panel:**

| Field | Details |
|-------|---------|
| Topic | Text input; auto-populated by dynamic topic populate (FR-1.5) if enabled |
| Payload | Text area; format selector: Plain Text, JSON, Hex, Base64 |
| QoS | Dropdown 0, 1, 2 (default from connection profile or global setting) |
| Retain | Checkbox (default from profile) |
| Publish button | Disabled if no active connection or topic empty |

**Subscribe:**

| Field | Details |
|-------|---------|
| Topic filter | Input (supports wildcards + and #) |
| QoS | Dropdown 0, 1, 2 |
| Subscribe button | Adds subscription |
| Active subscriptions list | Shows topic, QoS, unsubscribe action |
| Shared subscriptions | `$share/group/topic` syntax accepted for MQTT 5 |

**Message Viewer:**

- Displays messages arriving on subscribed topics in real time
- Each message row: timestamp, topic, QoS, retain flag, payload (truncated), expand details
- Payload formatting toggle: Plain Text, JSON (pretty), Hex, Base64
- Clicking a message populates publish panel topic (FR-1.5)
- Message details side panel: full payload, QoS, retain, timestamp, MQTT 5 user properties
- Color-coded QoS; monospace font for payload

**Business Rules:**

- Publishing requires active connection; if none, publish button disabled
- Subscribing requires active connection
- QoS 0/1/2 as per MQTT spec
- Retain flag only set on publish; retained messages from broker displayed with retain indicator
- Shared subscriptions treated as normal subscriptions but group name is part of filter
- Topic filters cannot be empty; invalid characters rejected

**Acceptance Criteria:**

- User can publish message with QoS 1, retain false to a topic
- Subscriber receives message with correct topic and payload
- User can subscribe with wildcard and receive matching messages
- Shared subscription works with MQTT 5 broker
- Message viewer updates in real time (<100ms)

#### FR-1.5: Dynamic Topic Populate in Publish Panel

| Requirement | Details |
|-------------|---------|
| **Behavior** | When user clicks on a topic label (or message entry whose topic is distinct) anywhere in the UI, the Publish panel's topic field is set to that exact topic |
| **Sources** | Topic Tree, Message Viewer (clicking message or topic), Search Results, Subscriptions List, any other topic-displaying component |
| **Configurable** | Enabled by default; can be disabled in Settings |
| **Visual indicator** | Source component shows highlight (e.g., blue outline or background) that topic is currently set in Publish panel; tooltip on hover: "Click to set publish topic" |
| **Manual edit** | Allowed after auto-population |
| **Highlight cleared** | When user manually changes topic in publish panel |
| **Multi-select** | Only last clicked topic used |

**Business Rules:**

- Behavior works regardless of connection state (topic populated, but publish button remains disabled until connection active)
- If multiple topics selected in multi-select context, only last clicked one used

**Acceptance Criteria:**

- Clicking topic in Topic Tree populates publish topic
- Clicking message in Message Viewer populates publish topic
- Clicking search result populates publish topic
- Disabling feature in settings stops auto-population
- User can manually edit after auto-population

#### FR-1.6: Message History Storage

| Requirement | Details |
|-------------|---------|
| **Storage** | Last N messages per topic (not per subscription filter). In-memory: Map<topic, Deque<StoredMessage>> with fixed max size N |
| **N configuration** | User-configurable, default 50, range 10-500 |
| **Stored message fields** | timestamp (Unix epoch milliseconds), topic (string), payload (raw bytes/base64 in memory), qos (integer), retain (boolean), user_properties (JSON object, MQTT 5 only, null if none) |
| **Per-topic** | Each concrete topic gets its own queue; for wildcard subscriptions, each concrete topic gets its own queue |
| **Persistence (optional)** | If "persist message history" setting enabled, each message also written to StoredMessage table in SQLite; on restart, loaded into memory per topic with same N limit (older beyond N discarded) |
| **Clear history** | Per topic (right-click topic in Topic Tree → Clear History) and global "Clear All History" button; clears in-memory and persisted if applicable |

**Business Rules:**

- N must be between 10 and 500; setting outside range rejected
- Changing N immediately truncates existing histories
- If persistence enabled, database trimmed to N per topic on startup and when N changes
- Clearing all history also clears persisted data

**Acceptance Criteria:**

- With N=50, receiving 60 messages for a topic results in only last 50 retained
- History per topic is independent
- Enabling persistence and restarting restores history
- Clear per topic removes only that topic's messages

#### FR-1.7: Live JSON Export

| Requirement | Details |
|-------------|---------|
| **Start/Stop** | User clicks "Start Export"; dialog prompts for topic filters (multi-select or comma-separated, supports wildcards), file path (save dialog); "Stop Export" closes file |
| **File conflict** | If file exists: radio buttons "Overwrite" or "Append"; default from Settings |
| **Format** | JSON Lines (NDJSON) – each line is self-contained JSON object |
| **Fields per line** | timestamp (Unix epoch milliseconds, integer), topic (string), qos (0/1/2), retain (true/false), payload (Base64 encoded string of raw payload), properties (optional object containing MQTT 5 user properties) |
| **Real-time** | Appending uses file handle with write/flush on each message (or buffer with periodic flush); flush after each write for real-time |
| **UI status** | "Exporting… N messages" and file path; export status indicator in status bar or dedicated panel |
| **Exit behavior** | If export active and user tries to exit app, prompt to stop export first |
| **Scope** | Only messages received after export starts (not historical); must specify at least one topic filter |

**Business Rules:**

- If target file exists and user chooses Overwrite → file truncated before writing
- If Append → new lines added to end
- Export does not alter message history

**Acceptance Criteria:**

- Start export with filter sensors/+; messages matching are written in real time
- File is NDJSON with correct fields
- Stop export closes file; no further writes
- Overwrite truncates existing file; append adds to end
- UI counter increments correctly

#### FR-1.8: Search Messages

| Requirement | Details |
|-------------|---------|
| **Search interface** | Search bar or dedicated dialog |
| **Criteria** | Topic pattern (text input, supports + and #), Payload substring (text input, case-sensitive by default; toggle optional), QoS (dropdown: Any, 0, 1, 2), Time range (from/to timestamp date/time pickers) |
| **Search logic** | Iterate over all stored messages (in memory, possibly across all topics). Topic pattern: use MQTT matching rules (exact or wildcard); if empty → match all. Payload substring: decode payload as UTF-8 text (if possible) or hex representation; check if substring exists (case-sensitive). QoS: if selected, match exact QoS. Time range: filter by timestamp between from and to (inclusive) |
| **Results** | Sorted by timestamp descending (most recent first); displayed similar to message viewer with topic, timestamp, QoS, retain, payload snippet; clicking result populates publish panel (FR-1.5); option to clear search and return to normal history view |
| **Performance** | For 10,000 messages, scan <500ms; in-memory linear scan acceptable; with SQLite if persisted, use indexed query |
| **Count** | Show count of matches |

**Business Rules:**

- Wildcard matching for topic uses MQTT rules: + matches one level, # matches multiple levels
- Empty topic pattern matches all topics

**Acceptance Criteria:**

- Search with topic pattern home/+/temp returns messages from home/livingroom/temp and home/kitchen/temp
- Search with payload substring returns matching messages
- Search with QoS filter returns only messages with that QoS
- Search with time range returns messages within range
- Search completes within 500ms for 10k messages

### 6.2 Embedded MQTT Broker Module

#### FR-2.1: Broker Configuration

| Requirement | Details |
|-------------|---------|
| **Start/Stop** | From UI; status indicator (running/stopped); only one embedded broker instance can run at a time |
| **Listeners** | Multiple listeners configurable: type (TCP/TLS/WS/WSS), port, optional TLS settings (server cert, private key, CA for mutual TLS); multiple listeners can be added/removed |
| **Protocol support** | MQTT 3.1.1 and 5.0 |
| **Features** | QoS 0/1/2, retained messages (in-memory for MVP; lost on stop), will messages, persistent sessions (store session state per client ID in SQLite for durability across broker restarts) |
| **Authentication** | Enable username/password; define user accounts (username, password) via UI |
| **ACL** | Define rules per user or topic: allow/deny publish/subscribe on specific topic patterns; ACL rules applied in order; default deny if no match |
| **$SYS topics** | Broker publishes stats like connections, messages received/sent at intervals; visible to subscribed clients |
| **Bridging** | User can configure bridge to another MQTT broker: specify remote broker address, credentials, topic mappings (in/out); bridge connects and forwards messages |
| **Resource limits** | Max connections (default 100), Max message size (bytes, default 1MB), Max topic depth (levels, default 32); enforced; when exceeded, broker rejects |

**Business Rules:**

- Only one embedded broker instance can run at a time
- If port conflict, broker fails to start with clear error
- TLS listener requires server certificate and private key
- Bridge is optional; if configured, connects when broker starts

**Acceptance Criteria:**

- User starts broker on port 1884; external client can connect
- Broker supports QoS 0/1/2
- Retained messages work
- Authentication: correct username/password required; wrong credentials rejected
- ACL: restricted topic not accessible
- $SYS topics visible to subscribed clients
- Bridge forwards messages to remote broker
- Resource limits enforced

#### FR-2.2: Broker Integration with UI

| Requirement | Details |
|-------------|---------|
| **Statistics Dashboard** | Uptime (formatted), Connected clients count, Messages in/sec, out/sec (or total); updates every second; displayed on Dashboard or Broker tab |
| **Client Sessions** | Table of connected clients: Client ID, IP address, protocol, connected since, subscriptions count; view only (no disconnect); clicking a client shows its subscriptions (topic, QoS) |
| **Retained Messages** | List: topic, payload (truncated), QoS; ability to delete (publish empty retained message to that topic) |
| **Activation** | Only active when broker is running |

**Acceptance Criteria:**

- Stats update correctly
- Active clients are listed
- Retained messages can be inspected and deleted

### 6.3 Message Queue System

#### FR-3.1: Exchanges and Queues

**Exchanges:**

| Type | Description |
|------|-------------|
| Direct | Exact routing key match |
| Topic | Wildcard routing |
| Fanout | Broadcast to all bound queues |
| Headers | Route based on header attributes |

**Queues:**

| Property | Details |
|----------|---------|
| Name | Unique |
| Durable | Boolean; durable queues persist messages to SQLite; transient queues only in memory |
| TTL | Seconds, optional; messages expire after duration; expired messages either dropped (if no DLX) or routed to DLX |
| Max length | Optional; if set, when exceeded, messages dropped or dead-lettered |
| Dead Letter Exchange | Optional; if configured, expired/rejected messages published to DLX |

**Bindings:**

- User creates binding between exchange and queue with routing key (for direct/topic) or header matcher (for headers)
- Via visual editor
- For fanout, no routing key

**Message Flow:**

- When message published to exchange, routed to bound queues based on exchange type and routing key
- Queues store messages until consumed
- Consumer can ack manually or auto-ack (per queue setting)
- Queue depth = number of messages waiting
- Consumer count = number of active consumers (based on internal consumers for routing to MQTT/jobs)

**UI Metrics:** Queue depth, consumer count, in rate, out rate

**Business Rules:**

- Queue names and exchange names unique
- Durable queue persists messages across restart; transient loses on shutdown
- TTL applies to each message from enqueue time
- If no consumer, messages accumulate until max length (if set) then drop or dead-letter

**Acceptance Criteria:**

- Create exchange types; publish message routed correctly
- Create durable queue; messages survive restart
- TTL expires message and sends to DLQ
- UI shows correct depth and rates

#### FR-3.2: Bindings and Routing Rules

**Binding Editor:**

- List of exchanges and queues
- User selects exchange, queue, enters routing key (direct/topic) or header attributes (headers type)
- Bindings stored in Binding table

**MQTT → Queue Routing:**

- Create rule: source MQTT topic pattern (wildcards), condition (optional JSON path expression or simple equality), destination queue
- When MQTT message arrives and matches pattern and condition → enqueue to queue
- Condition example: `payload.temp > 30` (using JSON path). UI provides simple builder (field, operator, value)
- Rules evaluated in real time; latency <10ms

**Queue → MQTT Routing:**

- Create rule: source queue, destination MQTT topic
- When message consumed from queue → publish to MQTT topic
- Optional transformation: extract JSON field from payload and use as topic or payload (simple transformation UI; for MVP, support JSON field extraction only)

**UI:**

- Rules list with enable/disable
- Visual rule editor: form with source type, source pattern, condition builder, action type, action parameters
- "Test" button to simulate with sample message

**Business Rules:**

- If condition fails, no action
- Transformation errors (e.g., missing field) cause message to be dropped or sent to DLQ (log error and drop)
- Rules evaluated in real time; latency <10ms

**Acceptance Criteria:**

- Create binding and publish message; queue receives
- Create MQTT→queue rule with condition; only matching messages enqueued
- Create queue→MQTT rule; message consumed from queue is published to topic
- Transformation works

### 6.4 Job Queue System

#### FR-4.1: Job Types and Scheduling

**Job Fields:**

| Field | Details |
|-------|---------|
| Type | Built-in: HTTP Request, Publish MQTT, External Command/Script |
| Data | Parameters (e.g., URL, method, headers, body for HTTP; connection ID, topic, payload, QoS, retain for MQTT; command line for external) |
| Priority | Low, Normal, High, Critical |
| Status | Queued, Active, Completed, Failed, Stalled, Cancelled |
| Retries | Current retry count |
| Max Retries | Configurable per job; default 3 |
| Delay Until | For delayed jobs: now + delay or absolute timestamp |
| Progress | 0-100% |
| Parent ID | For dependencies; if set, job not started until parent completes successfully |
| Queue Name | For rate limiting |

**Job Types:**

| Type | Description |
|------|-------------|
| Delayed | Execute after specified delay or at specific time |
| Priority | Low/Normal/High/Critical; affects ordering when multiple jobs ready |
| Retry with exponential backoff | On failure, retried up to max_retries times; backoff: base delay configurable (default 5s), multiplier 2; formula: `initialDelay * (multiplier^retryCount)` |
| Parent-Child Dependencies | If parent_id set, job not started until parent completes successfully; if parent fails, child jobs not executed and marked "cancelled" |
| Bulk Submission | UI allows entering multiple jobs (JSON array or CSV) and enqueueing at once |

**Business Rules:**

- Max retries configurable per job; default 3
- Backoff delay = initialDelay * (multiplier^retryCount)
- If parent fails, child jobs not executed and marked "cancelled"
- Rate limiting (from FR-4.2) may delay execution

**Acceptance Criteria:**

- Create delayed job; executes after delay
- Priority job runs before lower priority when both ready
- Job fails, retries with backoff, eventually succeeds
- Parent-child dependency works
- Bulk submission creates multiple jobs

#### FR-4.2: Job Processing

**Built-in Workers:**

| Worker | Description |
|--------|-------------|
| HTTP Request | Job data contains URL, method, headers, body; worker performs HTTP call |
| Publish MQTT | Job data contains MQTT connection ID, topic, payload, QoS, retain; worker publishes |
| External Command | Job data contains command line; worker spawns process, captures stdout/stderr, exit code |

**Progress Tracking:**

- For external commands: progress can be inferred from output? Not reliable; for MVP, progress is 0% until completed then 100%. For HTTP/MQTT: progress is 0 until done. UI shows progress bar.

**Timeouts:**

- Per job configurable timeout (seconds); if exceeded, worker kills job (for external command: kill process; for HTTP: abort request; for MQTT: cannot abort publish but mark failed)

**Rate Limiting:**

- Per queue (queue_name field) max jobs per minute; if exceeded, jobs remain queued

**Lifecycle Events:**

- Status changes: queued → active → completed/failed/stalled
- On each event, if configured, trigger webhook (HTTP POST with JSON event) or execute a script
- Best-effort; failures logged

**UI:**

- Job details view shows logs (stdout/stderr) for external commands
- Ability to retry, cancel, delete jobs (FR-6.6)

**Business Rules:**

- Only one worker per job at a time
- If job timeout occurs, status = failed with timeout reason
- Webhook/script triggers are best-effort; failures logged

**Acceptance Criteria:**

- HTTP job executes and completes
- MQTT publish job publishes message
- External command job runs script and captures output
- Timeout kills long-running job
- Rate limit prevents exceeding max jobs/min
- Webhook called on status change

#### FR-4.3: Job Persistence

| Requirement | Details |
|-------------|---------|
| **Storage** | All job definitions and current states saved in SQLite |
| **On restart** | Jobs restored and resume processing if in queued/active states |
| **Active jobs at shutdown** | Marked as stalled; user can retry them (no auto-retry for safety) |
| **Queued jobs** | Continue normally |
| **Delayed jobs** | With future delay_until remain scheduled |

**Business Rules:**

- Jobs in active state after crash are considered failed/stalled; user must manually retry (or auto-retry if max_retries left). Chosen: mark as stalled and allow retry.

**Acceptance Criteria:**

- Create job, close app, reopen; job appears with same state
- Queued job resumes processing
- Active job at shutdown becomes stalled

### 6.5 Routing & Rule Engine

#### FR-5.1: Rule Definition

**Rule Structure:**

| Component | Options |
|-----------|---------|
| **Source** | MQTT topic pattern, Queue (message consumed), Job event (e.g., job completed with status) |
| **Condition** | Optional: payload filter (JSON path, header match) |
| **Action** | Route to MQTT topic, Enqueue to queue, Create job, Execute script |

**Behavior:**

- Rules stored in RoutingRule table
- Engine processes events in real time
- Evaluation order: rules evaluated in order of creation; all matching rules execute (not first-match-only)
- Condition must evaluate true for action to run
- Latency: <10ms overhead

**Business Rules:**

- All matching rules execute (not first match only)

**Acceptance Criteria:**

- Create rule MQTT→job; message triggers job creation
- Create rule job event→MQTT; job completion publishes message
- Condition filters correctly
- Latency <10ms for evaluation

#### FR-5.2: Rule UI

| Requirement | Details |
|-------------|---------|
| **Editor** | Form-based rule editor with dynamic forms based on source type and action type |
| **Condition builder** | Simple field, operator, value; or advanced JSON path expression |
| **Test** | "Test" button opens dialog to input sample message (JSON) and shows whether rule matches and what action would be taken; does not actually execute action (only simulates) |
| **Management** | Rule list with edit, delete, enable/disable |

**Acceptance Criteria:**

- User can create rule via UI
- Test with sample message shows match/mismatch
- Rule can be enabled/disabled

### 6.6 General UI Requirements

#### FR-6.1: Dashboard

| Widget | Details |
|--------|---------|
| MQTT | List of active connections with status |
| Broker | If running: uptime, clients, msg rate |
| Queues | Total depth, number of queues |
| Jobs | Active, queued, completed today |
| System | CPU %, memory usage (of UniMQ process) |
| Updates | Every 1-2 seconds |
| Layout | Card-based layout |

#### FR-6.2: Connection Manager

- Table: Name, Host:Port, Protocol, Version, Status (icon+text), Actions
- Connect button toggles to Disconnect when connected
- Edit opens profile editor
- Delete asks confirmation
- Details shown as tooltip or inline

#### FR-6.3: Topic Tree

- Visual tree of topics from active subscriptions (actual topics, not filters; only topics with at least one message appear)
- Live update when new topics appear
- Expand/collapse
- Clicking leaf populates publish topic (FR-1.5)

#### FR-6.4: Message Viewer

- Shows messages from history for selected topic (or all if "All Topics" selected)
- Pagination: load 100 at a time, infinite scroll
- Format dropdown: JSON, Text, Hex, Base64
- Click on message row highlights and shows details in side panel
- Details include: QoS, retain, timestamp, user properties
- Clicking topic or message sets publish topic
- If history cleared, viewer empties

#### FR-6.5: Queue Dashboard

| Column | Details |
|--------|---------|
| Name | Queue name |
| Durable | Boolean |
| Depth | Number of messages waiting |
| Consumer Count | Number of active consumers |
| In Rate | Messages in per second |
| Out Rate | Messages out per second |

**Actions:** Purge (clear all messages, not queue definition), Delete (remove queue and bindings and messages), Inspect (open queue message list with ability to delete individual)

#### FR-6.6: Job Dashboard

| Column | Details |
|--------|---------|
| ID | Job identifier |
| Type | Job type |
| Priority | Low/Normal/High/Critical |
| Status | Queued/Active/Completed/Failed/Stalled/Cancelled |
| Progress | 0-100% |
| Retries | Current/MAX |
| Created | Timestamp |
| Scheduled | Timestamp (for delayed) |
| Action | Retry (if failed/stalled), Cancel (if queued/active), Delete |

**Filters:** By status  
**DAG View:** Visual representation of parent-child relationships using graph nodes; toggle

**Business Rules:**

- Retry resets status to queued, increments retry count
- Cancel sets status cancelled
- Delete removes job record (and children? If parent deleted, children orphaned; maybe cascade)

#### FR-6.7: Settings

| Category | Options |
|----------|---------|
| Theme | Dark/Light |
| Default QoS | 0/1/2 |
| History Size | 10-500 (default 50) |
| Export Options | Default overwrite/append behavior |
| Dynamic Topic Populate | Enable/disable (default enabled) |
| Accessibility | Reduce Motion: System Default, On, Off |
| Export/Import | All configurations (connections, rules, queues, jobs) as JSON/YAML |

### 6.7 Persistence and Storage (FR-7)

| Requirement | Details |
|-------------|---------|
| **All configurations** | Stored locally (connections, rules, queue definitions, job definitions) |
| **Message history** | Optional persistence (toggle in settings) |
| **Job states and queue messages** | Persisted by default (durable) |
| **High-performance backend** | Optional, selectable for high-throughput scenarios (deferred) |
| **Database** | SQLite with WAL mode, foreign keys, busy_timeout; fixed application-data directory |
| **Encryption** | Sensitive fields (passwords, private keys) encrypted with AES-256-GCM; keys in OS secure storage |
| **Backup/Restore** | Via export/import |
| **Schema** | Versioned using PRAGMA user_version; migrations applied automatically on startup |

---

## 7. End-to-End Workflows (E2E-1 through E2E-9)

### E2E-1: Connect to an External MQTT Broker and Publish/Subscribe

**Given:** User has a running MQTT broker

**Steps:**

1. User creates a new connection profile
2. Fills in host/port
3. Selects MQTT 5.0
4. Clicks Connect

**Expected:**

- Connection status shows "Connected"
- UI displays broker information

**Steps (continued):**

5. User subscribes to topic `test/+/temp` with QoS 1
6. User publishes a message to `test/room1/temp` with QoS 1 and payload `{"temp":23.5}`

**Expected:**

- Message appears in message viewer for that topic with QoS 1 and correct payload

---

### E2E-2: Use Embedded Broker

**Given:** User starts the embedded broker on port 1884

**Steps:**

1. Another MQTT client publishes to `hello/world`

**Expected:**

- UniMQ UI shows the broker receiving the message (if subscribed to that topic or in broker statistics)
- Any local MQTT client connection to this broker can subscribe and receive the message

---

### E2E-3: Route MQTT Message to a Queue

**Given:** User has an MQTT connection and a message queue named `alerts`

**Steps:**

1. User creates a routing rule: source MQTT topic `sensors/+`, condition `payload.temp > 30`, action enqueue to `alerts`
2. User publishes an MQTT message to `sensors/room1` with payload `{"temp":32}`

**Expected:**

- Queue `alerts` depth increases by 1
- Message appears in queue inspector

---

### E2E-4: Schedule a Delayed Job

**Given:** User opens the job queue dashboard

**Steps:**

1. User creates a job of type "Publish MQTT" with payload, delay of 10 seconds, and priority high

**Expected:**

- Job appears in scheduled list
- After 10 seconds, job moves to active, then completed
- Corresponding MQTT message is published to the configured topic

---

### E2E-5: Store Last 50 Messages and Review

**Given:** User has subscribed to topic `device/+/data`

**Steps:**

1. 60 messages are published rapidly to that topic

**Expected:**

- Message history for that topic shows only the last 50 messages (oldest 10 discarded)
- User can scroll through them and see details

---

### E2E-6: Live Export to JSON File

**Given:** User has an active MQTT subscription

**Steps:**

1. User clicks "Start Export"
2. Selects topics
3. Chooses a file path `export.jsonl`

**Expected:**

- Export status indicator shows "Exporting… 0 messages"

**Steps (continued):**

4. Messages arrive

**Expected:**

- Each message is appended as a new line in `export.jsonl` in real time
- Export counter increments

**Steps (continued):**

5. User clicks "Stop Export"

**Expected:**

- File is closed and no further messages are written
- User can open the file and see one JSON object per line

---

### E2E-7: Search Stored Messages

**Given:** User has stored messages from topics `home/livingroom/temp`, `home/kitchen/temp`, and `office/temp`

**Steps:**

1. User searches with topic pattern `home/+/temp`
2. User searches with payload substring `"23"`

**Expected:**

- Only messages from `home/livingroom/temp` and `home/kitchen/temp` that contain `"23"` in the payload are shown

---

### E2E-8: Persistence of Configuration and History

**Given:** User has created connections, routing rules, queues, and jobs

**Steps:**

1. User closes the application
2. User reopens the application

**Expected:**

- All configurations are restored
- If message history persistence was enabled, the last 50 messages per topic are still available

---

### E2E-9: Publish to a Selected Topic via Topic Tree (Dynamic Populate)

**Given:** User has an active MQTT connection and is subscribed to topic pattern `home/+/temperature`

**Steps:**

1. User clicks on a specific topic (e.g., `home/livingroom/temperature`) in the topic tree

**Expected:**

- Publish panel's topic field automatically changes to `home/livingroom/temperature`

**Steps (continued):**

2. User types a payload (e.g., `"23.5"`)
3. User clicks Publish

**Expected:**

- Message is published to that exact topic
- User can see it in the message history (if subscribed) or in the broker's message flow

---

## 8. Non-Functional Requirements

### 8.1 Performance

| Metric | Target |
|--------|--------|
| MQTT client | Handle ≥5,000 messages/sec incoming |
| Embedded broker | Handle ≥10,000 messages/sec (QoS 0) on 4-core CPU |
| Message queue | Enqueue/dequeue ≥2,000 messages/sec with persistence |
| Job queue | Schedule and process ≥100 jobs/sec |
| UI latency | Message display delay <100ms from receipt |
| Search | Complete across 10,000 messages <500ms |

### 8.2 Resource Usage

| Metric | Target |
|--------|--------|
| Binary size | <15 MB (installer) |
| Memory (idle) | <100 MB |
| Memory (heavy load) | <200 MB |
| CPU (idle) | <1% |

### 8.3 Cross-Platform

| Requirement | Details |
|-------------|---------|
| Windows | 10+ |
| macOS | 11+ |
| Linux | Common distributions |
| Consistency | Consistent behavior and UI across platforms |

### 8.4 Security

| Requirement | Details |
|-------------|---------|
| Sensitive data | Encrypted at rest (passwords, private keys) |
| TLS | 1.2+ supported |
| Network calls | No external network calls except user-initiated MQTT/broker connections |
| SQLite permissions | File permissions set to 600 (owner read/write only) where possible |
| Tauri CSP | Configured to disallow remote content |
| Third-party audit | reactbits and orbs libraries must not make external network requests; audited before inclusion |

### 8.5 Usability

| Requirement | Details |
|-------------|---------|
| UI | Intuitive, responsive; dark/light theme |
| Keyboard shortcuts | For common actions (connect, publish, subscribe) |
| Tooltips | And built-in documentation |
| Config files | No need to edit config files manually; everything via GUI |
| Reduce Motion | Setting under Settings → Accessibility with options: System Default, On, Off |
| Automatic detection | Conservative low-performance device detection to reduce effects automatically |

### 8.6 Reliability

| Requirement | Details |
|-------------|---------|
| Crash-safe | Local storage transactions ensure data integrity |
| Network errors | Graceful handling with clear user feedback |
| Data loss | No data loss for persisted queues/jobs on normal shutdown |
| Active jobs after crash | Marked as stalled; user must manually retry |

### 8.7 Maintainability & Extensibility

| Requirement | Details |
|-------------|---------|
| Architecture | Modular with clear boundaries |
| Plugin system | For broker extensions and job processors (future) |
| Code | Well-documented and APIs for contributors |
| Visual effects | Kept isolated in `effects/` directory for easy removal/replacement |
| Broker abstraction | Internal broker abstraction to allow replacement of rumqttd without affecting other modules |

---

## 9. Data Model

### 9.1 Conceptual Data Model (Technology-Agnostic)

| Entity | Fields |
|--------|--------|
| **Connection** | id, name, protocol, host, port, client_id, mqtt_version, keep_alive, clean_session, tls_config (JSON blob), will_config (JSON blob), auth (username, encrypted password), default_qos, default_retain |
| **StoredMessage** | id, topic, payload (binary/blob), qos, retain, timestamp, properties (JSON, MQTT 5 user properties) |
| **MessageQueue** | id, name, durable, ttl, max_length, dead_letter_queue_id |
| **Exchange** | id, name, type (direct/topic/fanout/headers) |
| **Binding** | id, exchange_id, queue_id, routing_key, headers |
| **Job** | id, type, data, priority, status, retries, max_retries, delay_until, progress, parent_id, queue_name |
| **RoutingRule** | id, source_type, source_pattern, condition (JSON), action_type, action_params (JSON) |
| **ExportSession** | id, file_path, topic_filters, started_at, message_count |
| **Settings** | id, key, value |

### 9.2 Database Requirements

- SQLite 3.x via rusqlite
- DB file in fixed application-data directory (not user-selectable for MVP)
- WAL mode, foreign keys, busy_timeout
- Schema versioned using PRAGMA user_version
- Migrations applied automatically on startup
- Indexes: idx_connection_name (unique), idx_storedmessage_topic_timestamp, idx_job_status, etc.
- For message history with persistence: capped table or delete older entries on insert to maintain N limit
- BLOB for payloads, TEXT for JSON
- No direct access to SQLite from frontend; all DB operations go through Rust/Tauri commands

---

## 10. UI/UX Requirements

### 10.1 Component Architecture

```
components/
├── ui/           # shadcn/ui (all functional components)
├── analytics/    # Product-specific components
└── effects/      # React Bits / decorative effects (wrapped local components)
    ├── Orb.tsx
    ├── CountUp.tsx
    └── ...
```

**Rules:**

- React Bits components must be wrapped inside local components in `effects/`
- Business logic must never directly import React Bits
- React Bits kept out of business logic and state management; presentational only
- Animation configuration stays within wrapper components

### 10.2 State Management (Zustand)

- Use Zustand for UI/session state (active tab, selected topic, UI preferences)
- Durable state in SQLite via Rust backend; frontend fetches via Tauri commands and stores in Zustand for rendering
- Runtime state (live messages, broker stats, job progress) streamed via Tauri events and stored in Zustand
- Use selectors to avoid re-renders

### 10.3 Visual Effects (reactbits.dev + orbs.jakubantalik.com)

**MVP Allowed Components:**

| Component | Usage | MVP |
|-----------|-------|-----|
| Orb | Dashboard ambient background | Yes |
| Count Up | Dashboard KPI number transitions | Yes |

**Post-MVP (each requires license verification):**

- Animated Gradient (optional premium dashboard treatment)
- Text Animations (hero/empty-state micro-interactions)
- Spotlight / Hover Effects (selected cards or premium interaction states)

**Never Allowed:**

- Magnetic / Cursor Effects
- Particle Effects
- Complex 3D/WebGL

**Rules:**

- React Bits must not replace shadcn/ui
- Use only where animation materially improves UX
- All React Bits components wrapped behind local components in `effects/` directory
- Lazy loading: Orb dynamically imported only after dashboard mounts; CountUp lazy loaded only when KPI cards visible
- Never block application startup, SQLite initialization, or dashboard KPI rendering
- Respect `prefers-reduced-motion`
- Disable on low-performance devices based on conservative runtime heuristic
- Use GPU-friendly transforms; avoid excessive canvas/WebGL rendering
- Decorative animation must be non-critical UI and never part of critical rendering path
- Must not add more than 5 MB memory overhead and 2% CPU usage on average
- Must maintain 60 FPS on baseline reference machine (4+ CPU cores, 16 GB RAM, SSD) when active

**Orbs Integration:**

- Lazy loading: dynamically imported only after dashboard has mounted, using client-side dynamic import with SSR disabled
- Load only on pages that use it
- Application Startup → Core dashboard renders → then dynamic import of Orb → initialize animation
- Never block application startup, SQLite initialization, or dashboard KPI rendering
- Respect prefers-reduced-motion
- Disable on low-performance devices if necessary
- Use GPU-friendly transforms; avoid excessive canvas/WebGL rendering

**Automatic Low-Performance Detection:**

- Lightweight heuristic runs at startup (and possibly on window resize)
- Signals: navigator.hardwareConcurrency (if available), device memory (if available), initial frame rate measurement (short test), or other non-intrusive checks
- Conservative: only disable effects if device clearly falls below threshold (e.g., ≤2 cores or ≤4 GB RAM) or if initial frame rate is consistently <30 FPS
- When effects auto-disabled, show small unobtrusive notice in UI with option to re-enable
- False positives should be minimized

### 10.4 Reduce Motion Setting

**Location:** Settings → Accessibility

**Options:** System Default, On, Off

**When On (or if system prefers reduced motion and setting is System Default), disable or significantly reduce:**

- Orb animations
- Count-up animations
- Page transitions
- Hover animations
- Animated gradients
- Decorative particle effects
- Chart entrance animations
- Other non-essential motion

**Rule:** Application must never rely on animation to communicate essential information

### 10.5 Performance Optimizations

- React.memo, useCallback, and code splitting for non-critical components
- Avoid heavy animations during high message throughput
- Virtualize message lists with @tanstack/react-virtual
- Use GPU-friendly transforms in CSS animations

### 10.6 UI Components Summary

| Component | Description |
|-----------|-------------|
| Dashboard | Card-based layout with MQTT connections, broker stats, queue depths, jobs, system resource usage; updates every 1-2 seconds |
| Connection Manager | Table: Name, Host:Port, Protocol, Version, Status (icon+text), Actions; Connect/Disconnect, Edit, Delete with confirmation |
| Topic Tree | Hierarchical tree of topics from active subscriptions; live update; expand/collapse; click to populate publish topic |
| Message Viewer | List of messages for selected topic with pagination/infinite scroll (100 at a time); payload formatting toggle; message details side panel; click to populate publish topic |
| Queue Dashboard | Table: Name, Durable, Depth, Consumer Count, In Rate, Out Rate; actions: Purge, Delete, Inspect |
| Job Dashboard | Table: ID, Type, Priority, Status, Progress, Retries, Created, Scheduled, Action; filters by status; DAG view toggle; actions: Retry, Cancel, Delete |
| Settings | Global preferences: theme, default QoS, history size, export options, dynamic topic populate enable/disable, Reduce Motion; export/import configurations as JSON/YAML |
| Profile Editor | Tabbed sections: General, Security, Last Will, Advanced |
| Publish Panel | Topic, Payload (with format selector), QoS, Retain, Publish button |
| Subscribe Panel | Topic filter input, QoS dropdown, Subscribe button, active subscriptions list |
| Search Panel | Topic pattern, payload substring, QoS dropdown, time range, Search button, results count |
| Rule Editor | Form-based with source type dropdown, pattern input, condition builder, action type dropdown, action parameters form; Test button |
| Broker Settings | Tabs: Listeners, Authentication/ACL, Bridging, Limits; Start/Stop button |
| Export Dialog | Topic filters (multi-select), file path (save dialog), overwrite/append option |

---

## 11. Security & Privacy

| Requirement | Details |
|-------------|---------|
| **TLS** | 1.2+ enforced by MQTT crates |
| **Encryption at rest** | AES-256-GCM for passwords, private keys |
| **Encryption key storage** | OS keychain via keyring crate; no fallback to hardcoded key; retrieved at runtime |
| **SQLite permissions** | File permissions set to 600 (owner read/write only) where possible |
| **No telemetry** | No external calls except user-initiated |
| **External command execution** | Restricted to user-selected scripts; path validated |
| **Tauri CSP** | Configured to disallow remote content |
| **Third-party audit** | reactbits and orbs libraries must not make external network requests; audited before inclusion |
| **File system access** | Only via Tauri commands with scope restrictions |
| **No direct DB access** | Frontend cannot access SQLite directly |

---

## 12. Persistence & Storage

| Requirement | Details |
|-------------|---------|
| **All configurations** | Stored locally (connections, rules, queue definitions, job definitions) |
| **Message history** | Optional persistence (toggle in settings); if enabled, saved to SQLite and loaded on restart |
| **Job states and queue messages** | Persisted by default (durable); durable queues persist messages to SQLite; transient queues only in memory |
| **High-performance backend** | Optional, selectable for high-throughput scenarios (deferred) |
| **Database** | SQLite with WAL mode, foreign keys, busy_timeout; fixed application-data directory |
| **Encryption** | Sensitive fields (passwords, private keys) encrypted with AES-256-GCM; keys in OS secure storage |
| **Backup/Restore** | Via export/import |
| **Schema versioning** | PRAGMA user_version; migrations applied automatically on startup |
| **No manual config editing** | Everything via GUI |

---

## 13. Business Rules

| Rule | Description |
|------|-------------|
| **Message History** | Only the most recent N messages per topic are retained (N configurable, default 50). Older messages are discarded. |
| **Routing Conditions** | A routing rule only triggers if the source message matches the pattern AND the optional payload condition evaluates true. |
| **Job Retry** | Retries follow exponential backoff with configurable maximum attempts and delay; after max retries, job marked failed. |
| **Queue TTL** | Messages with TTL expire and are either dropped or moved to DLQ based on configuration. |
| **DLQ** | Dead Letter Exchanges can be bound to queues to handle failed messages. |
| **Export File** | If target file exists, user chooses overwrite or append; export appends JSON lines in real time. |
| **Dynamic Topic Populate** | Enabled by default; can be disabled in settings. |
| **Broker Authentication** | Only configured username/password pairs can connect; ACL controls topic access. |
| **Job Dependencies** | Parent-child dependencies require parent job to complete before child starts. |
| **Rate Limiting** | Job queue can restrict max jobs per minute per queue. |
| **Profile Name** | Must be unique; duplicate shows error. |
| **Protocol Change** | When protocol changes, port auto-fills but user may override. |
| **Client ID** | Auto-generation uses UUID or random string; user can modify. |
| **Clean Session = false** | Implies persistent session with broker (must handle session resumption correctly). |
| **Deleting Profile** | Does not affect active connection; if connected, first disconnects. |
| **TLS + Empty CA + Verify Server = true** | Connection fails with error. |
| **Mutual TLS Missing Cert/Key** | Connection fails. |
| **Passwords/Private Keys** | Never displayed in plaintext after entry; encrypted before storing. |
| **Export Profile** | Excludes password and private key by default. |
| **Will Configuration** | Can only be enabled if topic is non-empty. |
| **Will Delay/Content Type** | Only applicable to MQTT 5; if MQTT version is 3.1.1, fields hidden/disabled. |
| **Will Retain/QoS Defaults** | Retain defaults to false; QoS defaults to 0. |
| **History Persistence** | If enabled, database trimmed to N per topic on startup and when N changes. |
| **Clear All History** | Also clears persisted data. |
| **Publish Requires Connection** | If no active connection, publish button disabled. |
| **Subscribe Requires Connection** | Subscribing requires an active connection. |
| **Topic Filter** | Cannot be empty; invalid characters rejected. |
| **Shared Subscriptions** | Treated as normal subscriptions but group name is part of filter. |
| **Broker Instance** | Only one embedded broker instance can run at a time. |
| **Port Conflict** | Broker fails to start with clear error. |
| **TLS Listener** | Requires server certificate and private key. |
| **ACL Rules** | Applied in order; default deny if no match. |
| **Bridge** | Optional; if configured, connects when broker starts. |
| **Deleting Retained Message** | Done by publishing zero-byte payload with retain flag to that topic. |
| **Queue/Exchange Names** | Unique. |
| **Durable Queue** | Persists messages across restart; transient loses on shutdown. |
| **TTL** | Applies to each message from enqueue time. |
| **No Consumer** | Messages accumulate until max length (if set) then drop or dead-letter. |
| **Transformation Errors** | Cause message to be dropped or sent to DLQ (log error and drop). |
| **Rules Evaluation** | All matching rules execute (not first-match-only). |
| **Rule Test** | Does not actually execute action; only simulates. |
| **Job Max Retries** | Configurable per job; default 3. |
| **Backoff Formula** | `initialDelay * (multiplier^retryCount)`. |
| **Parent Fails** | Child jobs not executed and marked "cancelled". |
| **Job Timeout** | Status = failed with timeout reason. |
| **Webhook/Script Triggers** | Best-effort; failures logged. |
| **Active Jobs at Shutdown** | Marked as stalled; user can retry (no auto-retry for safety). |
| **Delete Parent with Children** | Children orphaned; maybe cascade (open question). |
| **Retry Job** | Resets status to queued, increments retry count. |
| **Cancel Job** | Sets status cancelled. |
| **Delete Job** | Removes job record. |

---

## 14. User Flows / Workflows

### 14.1 MQTT Debugging Flow

1. Create connection profile
2. Connect
3. Subscribe to topic filter
4. View live messages
5. Publish to topic (auto-populated)
6. Review history
7. Export traffic

### 14.2 Local Broker Setup Flow

1. Start embedded broker
2. Configure listeners/ports
3. Add authentication/ACL
4. Other clients connect
5. Monitor broker stats via dashboard

### 14.3 Message Routing Flow

1. Create queue
2. Define routing rule (source MQTT, condition)
3. Publish MQTT message
4. Verify message enqueued
5. Consume from queue
6. Optionally route to MQTT topic

### 14.4 Job Scheduling Flow

1. Open job dashboard
2. Create delayed job (type, payload, delay, priority)
3. Observe job lifecycle
4. On completion, verify side effect (e.g., MQTT message published)

### 14.5 Data Export Flow

1. Active subscription
2. Start JSON export
3. Select topics
4. Messages stream to file
5. Stop export
6. Open NDJSON file

### 14.6 Search Flow

1. Accumulate message history
2. Open search
3. Enter topic pattern/payload
4. View filtered results

---

## 15. Feature-Priority Matrix (MVP vs Post-MVP)

### 15.1 MVP Must Have

**MQTT Client:**

- Connection management (create, edit, delete, save, connect/disconnect, test connection)
- Authentication (username/password, TLS with CA cert, mutual TLS, verify server certificate, ALPN)
- LWT (topic, payload, QoS, retain, will delay/content type for MQTT 5)
- Publish/subscribe (QoS 0/1/2, retain, payload formats: text/JSON/hex/base64, wildcards +, #, shared subscriptions for MQTT 5)
- Dynamic topic populate (click any topic → auto-fill publish panel; configurable; visual highlight)
- Message history (last N per topic, configurable 10-500, default 50; in-memory; optional persistence)
- Live JSON export (NDJSON, real-time appending, start/stop, topic filters, overwrite/append, UI status)
- Search messages (topic pattern with wildcards, payload substring, QoS, time range; <500ms for 10k messages)

**Embedded Broker:**

- Start/stop broker
- Multiple listeners (TCP, TLS, WS, WSS)
- MQTT 3.1.1 and 5.0
- QoS 0/1/2, retained messages, will messages, persistent sessions
- Basic authentication (username/password) and ACL via UI
- $SYS topics
- Bridging to other MQTT brokers
- Resource limits (max connections, max message size, max topic depth)

**Broker UI Integration:**

- Real-time broker statistics (connections, msg/sec, uptime)
- View active client sessions and their subscriptions
- Inspect and delete retained messages

**Message Queue:**

- Exchanges: direct, topic, fanout, headers
- Durable and transient queues
- Manual/auto acknowledgement
- TTL and DLQ
- Visual editor for bindings and routing rules
- Queue dashboard (depth, consumer count, rates)
- Purge, delete, inspect messages

**Routing Rules:**

- MQTT → Queue routing with optional payload condition
- Queue → MQTT routing with optional transformation (JSON field extraction)
- Rule test capability

**Job Queue:**

- Delayed jobs, priority jobs, retry with exponential backoff, parent-child dependencies
- Bulk job submission
- Built-in workers: HTTP request, publish MQTT, external command/script
- Progress tracking, timeouts, rate limiting
- Lifecycle events triggering webhooks or scripts
- Job persistence across restart

**Routing & Rule Engine:**

- Rules with source (MQTT topic pattern, queue, job event), condition (payload filter, header match), action (route to MQTT topic, enqueue to queue, create job, execute script)
- Real-time evaluation <10ms
- Visual rule editor with test capability

**UI:**

- Dashboard (MQTT connections, broker stats, queue depths, jobs, system resource usage)
- Connection manager (list profiles, connect/disconnect, edit/delete)
- Topic tree (live update, click to populate publish)
- Message viewer (pagination/infinite scroll, formatting toggle, details panel)
- Queue dashboard (metrics, actions)
- Job dashboard (status, progress, retries, DAG view)
- Settings (theme, default QoS, history size, export options, dynamic topic populate, Reduce Motion)
- Export/import configurations as JSON/YAML

**Technology:**

- Tauri + Rust backend + Next.js/React + TypeScript + shadcn/ui + Tailwind + SQLite + Zustand
- AES-256-GCM encryption with OS keychain
- React Bits: Orb (dashboard background), CountUp (KPI numbers) only
- Orbs integration on Dashboard, lazy-loaded, with reduce motion support
- Code splitting for visual effects libraries
- Reduce Motion setting
- Automatic low-performance detection (conservative)
- GitHub Actions CI/CD

### 15.2 MVP Should Have

- Virtualized lists (@tanstack/react-virtual)
- Performance monitoring (console logs)

### 15.3 Post-MVP (Deferred)

**Features:**

- Plugin API
- Desktop notifications
- Localization (i18n)
- High-performance backend storage (e.g., RocksDB)
- Additional MQTT broker features (clustering)
- Optional cloud sync (with user consent)
- Encryption key backup/export
- User-selectable database location
- Performance Mode (separate from Reduce Motion)

**React Bits Components (each requires license verification):**

- Animated Gradient
- Text Animations
- Spotlight / Hover Effects

---

## 16. Open Questions

| # | Question | Status |
|---|----------|--------|
| 1 | Should auto-reconnect be supported? | Not in spec; may be added later |
| 2 | Should profile import/export via settings include passwords? | Handled: exclusion default |
| 3 | Should there be an option to use system trust store instead of custom CA? | Probably yes, but spec doesn't specify; can default to system if no CA provided |
| 4 | Should we support encrypted private keys with passphrase entry each time? | Likely yes for security |
| 5 | Should we support will payload as binary? | Spec says payload formatted as plain text/JSON/hex/base64 – same as publish |
| 6 | Can user have multiple simultaneous MQTT connections? | Spec not explicit; likely one active connection per profile, but user could have multiple profiles connected at once – needs decision |
| 7 | Should subscriptions be persisted across sessions? | Spec doesn't require; perhaps not in MVP |
| 8 | Should history also be stored per subscription filter rather than per topic? | Spec says per topic or per subscription filter; chosen per concrete topic for clarity |
| 9 | Should payload be stored as raw bytes or string? | Raw for binary support |
| 10 | Should export include messages from broker's own $SYS topics? | Only if filter matches |
| 11 | Should we support JSON pretty print for export? | No, NDJSON is single line per message |
| 12 | Should search be case-insensitive for payload? | Provide toggle |
| 13 | Should we support regex? | Not in spec, no |
| 14 | Should retained messages be persisted across broker restart? | Spec not explicit; often retained messages are stored in memory, but for persistence could store in DB – noted as open |
| 15 | Should broker support MQTT 5 features like user properties, topic aliases? | Yes, as part of MQTT 5 support |
| 16 | Should we allow disconnecting clients? | Not in spec, so no |
| 17 | How are messages consumed? | Through routing rules to MQTT/jobs, or does user manually consume? Spec describes routing from queues to MQTT topics and jobs. So consumption is automatic via rules. |
| 18 | Need to support multiple consumers? | Probably not for MVP |
| 19 | Should we support recurring jobs? | Not in spec |
| 20 | Should we support concurrency for job processing? | Spec not explicit; assume sequential or limited concurrency |
| 21 | Should active jobs be automatically restarted? | Safety concerns; probably no |
| 22 | Should rules support multiple actions? | Not in spec; single action |
| 23 | Should we support drag-and-drop visual flow? | Not required |
| 24 | Deleting parent with children: cascade or prevent? | Open question |
| 25 | MQTT broker library? | **Resolved:** Use rumqttd for MVP with internal abstraction; implement missing features internally first |
| 26 | State management? | **Resolved:** Zustand |
| 27 | Testing framework? | **Resolved:** Vitest + Playwright + Rust cargo test |
| 28 | CI/CD? | **Resolved:** GitHub Actions |
| 29 | Code signing? | **Resolved:** Required for release builds (Apple Developer ID + notarization for macOS; Authenticode for Windows) |
| 30 | SQLite database location? | **Resolved:** Fixed application-data directory for MVP |
| 31 | Encryption key backup? | **Resolved:** Out of scope for MVP |
| 32 | Next.js static export vs Vite? | **Resolved:** Keep Next.js + TypeScript |
| 33 | Rust async runtime? | **Resolved:** Tokio |
| 34 | Low-performance device detection? | **Resolved:** Conservative runtime heuristic using navigator.hardwareConcurrency plus other signals; not solely CPU count |
| 35 | React Bits components beyond MVP? | **Resolved:** Post-MVP only; each requires individual license verification before use |
| 36 | Performance Mode vs Reduce Motion? | **Resolved:** Keep only Reduce Motion for MVP; Performance Mode deferred |
| 37 | rumqttd unsupported features? | **Resolved:** Internal broker abstraction; implement missing capabilities internally first; upstream contribution later |

---

## 17. Acceptance Criteria Summary

### 17.1 Per E2E Workflow

| E2E | Acceptance Criteria |
|-----|---------------------|
| **E2E-1** | Connection status shows "Connected"; message appears in message viewer with QoS 1 and correct payload |
| **E2E-2** | UniMQ UI shows broker receiving message; local MQTT client connection can subscribe and receive message |
| **E2E-3** | Queue alerts depth increases by 1; message appears in queue inspector |
| **E2E-4** | Job appears in scheduled list; after 10 seconds moves to active then completed; corresponding MQTT message published |
| **E2E-5** | Message history shows only last 50 messages (oldest 10 discarded); user can scroll and see details |
| **E2E-6** | Export status shows "Exporting… 0 messages"; messages appended as new lines in real time; counter increments; stop export closes file; file contains one JSON object per line |
| **E2E-7** | Only messages from home/livingroom/temp and home/kitchen/temp containing "23" in payload are shown |
| **E2E-8** | All configurations restored; if history persistence enabled, last 50 messages per topic still available |
| **E2E-9** | Publish panel topic field auto-changes to clicked topic; message published to exact topic; visible in message history or broker message flow |

### 17.2 Per Functional Requirement

All functional requirements (FR-1.1 through FR-6.7) implemented and pass manual/automated tests.

### 17.3 Release-Level

- E2E workflows 1-9 pass on at least Windows and Linux
- Performance benchmarks meet Section 8.1 targets
- Binary size and memory usage meet Section 8.2 targets
- UI is responsive and visually consistent
- Dynamic topic populate behavior works in all applicable UI components
- Installer <15 MB on all platforms
- Memory <100 MB idle
- Broker throughput ≥10,000 msg/s
- UI latency <100 ms
- No plaintext sensitive data
- Code compiles
- Using reactbits/orbs on dashboard, UI maintains 60 FPS on reference hardware and memory stays under 200 MB
- With "Reduce Motion" enabled, animations are disabled and no visual effects cause lag
- "Reduce Motion" setting exists and when set to On, all decorative animations disabled or reduced to static states
- System prefers-reduced-motion preference is respected automatically
- License verification for React Bits and Orbs is completed and recorded
- Performance tests pass on baseline and lower-end machines
- Embedded broker (rumqttd) passes all functional broker tests (MQTT 3.1.1/5.0, QoS, retained, LWT, auth, ACL, $SYS, bridging)
- Automatic low-performance detection reduces or disables effects on lower-end test machine without user intervention

---

## 18. References

| Document | Description |
|----------|-------------|
| `feature-in_detail_prd.md` | Detailed feature elaboration for all functional requirements |
| `prd.md` | Product Requirements Document (PRD) – Version 1.0 |
| `requriment_prd.md` | Final Requirements Specification – Version 1.0 |
| `Technology_Stack_PRD.md` | Technology Stack PRD – Version 1.4 (Final Complete) |

---

*Generated with Codebuff 🤖*
*Co-Authored-By: Codebuff <noreply@codebuff.com>*