UniMQ — Phase 1 PRD
MQTT Explorer & Real-Time Message Workbench
Built with Electron + Next.js + Node.js Backend
Document Version: 3.0 (Final — Phase 1, Electron + Next.js Stack)
Status: Approved for Implementation
Prepared By: Senior Project Manager / Product Manager / Business Analyst / Client Representative / Solution Architect
Date: 2026-09-18

1. Product Overview
   1.1 Product Name
   UniMQ — Phase 1 (MQTT Explorer & Real-Time Message Workbench)

1.2 Purpose
Phase 1 delivers a lightweight, cross-platform desktop MQTT Explorer built on Electron (desktop shell), Next.js (renderer UI), and a Node.js backend running inside the Electron main process. It connects to MQTT brokers, subscribes to topics, visualizes the live topic tree, displays real-time messages, supports topic search, and enables live NDJSON export of all messages. No user login, no application-level authentication.

1.3 Business Objective
Deliver a fast, offline-first MQTT exploration and debugging tool.

Provide a superior alternative to existing MQTT explorers with real-time export, advanced search, and unique productivity features.

Establish the foundation for later UniMQ phases (broker, message queue, job queue, rule engine).

Ship a packaged desktop application with a single unified JavaScript/TypeScript stack.

1.4 Problem Statement
Existing MQTT explorer tools lack real-time streaming export, weak search across topics and payloads, inefficient message history, poor live topic visualization, and provide no payload diff or schema inference. Users are forced to switch between multiple tools.

1.5 Product Vision (Phase 1)
To be the fastest, lightest, and most productive MQTT Explorer available — a single desktop tool that connects, subscribes, visualizes, searches, and streams every message to disk in real time, with zero login friction, built entirely on Electron + Next.js + Node.js.

2. Scope
   2.1 In Scope (Phase 1)

# Module Description

1 MQTT Connection Connect to MQTT 3.1.1 / 5.0 brokers (TCP, TLS, WS, WSS)
2 Subscribe Subscribe to topics with wildcards
3 Topic Tree Live hierarchical topic tree with real-time population
4 Message Viewer Real-time message stream per topic
5 Message History Bounded in-memory + SQLite persistence
6 Topic Search Search across topics and payloads
7 Live NDJSON Export Real-time streaming export of all messages
8 Publish Panel Publish messages with dynamic topic auto-fill
9 Payload Viewer Multi-format payload rendering (Text, JSON, HEX, Base64)
10 Unique Features See Section 5.11
11 Settings Local settings persisted in SQLite
12 Cross-Platform Build Windows, macOS, Linux
2.2 Out of Scope (Phase 1)

# Item Reason

1 User login / user accounts Explicitly excluded
2 Application-level authentication Explicitly excluded
3 Embedded MQTT broker Phase 2
4 Message queue system Phase 3
5 Job queue system Phase 4
6 Rule engine Phase 5
7 Cloud sync Not in scope
8 Multi-user / RBAC Not in scope
9 Plugin SDK Future phase
10 Mobile apps Desktop only
11 Next.js SSR / ISR Not applicable — static export only
12 Next.js API routes Not used — backend runs in Electron main process
13 Rust / Tauri Explicitly removed
2.3 Assumptions
All Phase 1 assumptions have been resolved and incorporated as requirements.

2.4 Dependencies

# Dependency Type Purpose

D1 Electron 30+ External Desktop shell, main process, IPC
D2 Next.js 14+ (App Router, static export) Internal Renderer UI framework
D3 React 18+ Internal UI rendering
D4 TypeScript 5+ Internal Type safety
D5 Tailwind CSS Internal Styling
D6 shadcn/ui Internal Component library
D7 TanStack Virtual Internal Virtualized lists
D8 Zustand Internal Client state management
D9 React Hook Form + Zod Internal Forms + validation
D10 Monaco Editor Internal JSON payload editor
D11 MQTT.js (mqtt) External MQTT client engine (Node.js)
D12 better-sqlite3 External Local SQLite persistence
D13 electron-builder External Packaging/installers
D14 electron-store External Simple config persistence
D15 node-keytar or safeStorage External Credential encryption
D16 ws External WebSocket transport for MQTT.js
D17 pino External Structured logging
D18 diff (jsdiff) External Payload diff
D19 json-schema-inferrer External Schema inference
D20 cmdk External Command palette
D21 sonner External Toasts
2.5 Constraints

# Constraint

C1 Installer size < 150 MB (Electron baseline)
C2 Idle memory < 250 MB
C3 Idle CPU < 2%
C4 Client throughput ≥ 5,000 msg/sec
C5 Real-time UI updates at ≥ 60 FPS
C6 Offline-first: no mandatory cloud dependency
C7 Cross-platform: Windows 10/11, macOS Intel/Apple Silicon, Linux (Ubuntu 20.04+, Fedora 35+)
C8 No login, no application-level authentication
C9 Next.js must run in static export mode (output: 'export') — loaded via file:// in Electron
C10 No Next.js API routes, no server actions, no SSR — all backend logic in Electron main process
C11 All data fetching is renderer → IPC → main process → Node backend
C12 First Contentful Paint < 2.0s on cold start
C13 Context isolation enabled, nodeIntegration disabled
C14 Strict CSP enforced in renderer 3. Architecture (Electron + Next.js + Node.js)
3.1 High-Level Architecture
text
┌─────────────────────────────────────────────────────────────────┐
│ Electron Application │
│ │
│ ┌───────────────────────────────────────────────────────────┐ │
│ │ Renderer Process (Chromium) │ │
│ │ ┌─────────────────────────────────────────────────────┐ │ │
│ │ │ Next.js UI (Static Export) │ │ │
│ │ │ ┌────────────┐ ┌────────────┐ ┌──────────────┐ │ │ │
│ │ │ │ App Router │ │ Zustand │ │ shadcn/ui │ │ │ │
│ │ │ └────────────┘ └────────────┘ └──────────────┘ │ │ │
│ │ │ ┌────────────┐ ┌────────────┐ ┌──────────────┐ │ │ │
│ │ │ │ TanStack │ │ Monaco │ │ Tailwind │ │ │ │
│ │ │ │ Virtual │ │ Editor │ │ CSS │ │ │ │
│ │ │ └────────────┘ └────────────┘ └──────────────┘ │ │ │
│ │ └──────────────────────┬──────────────────────────────┘ │ │
│ │ │ │ │
│ │ contextBridge + preload │ │
│ │ │ │ │
│ └─────────────────────────┼──────────────────────────────────┘ │
│ │ │
│ Electron IPC (ipcRenderer / ipcMain) │
│ │ │
│ ┌─────────────────────────▼──────────────────────────────────┐ │
│ │ Main Process (Node.js) │ │
│ │ ┌──────────────────────────────────────────────────────┐ │ │
│ │ │ Backend Services │ │ │
│ │ │ ┌────────────┐ ┌────────────┐ ┌──────────────┐ │ │ │
│ │ │ │ MQTT.js │ │better- │ │ File I/O │ │ │ │
│ │ │ │ (MQTT) │ │sqlite3 │ │ (NDJSON) │ │ │ │
│ │ │ └────────────┘ └────────────┘ └──────────────┘ │ │ │
│ │ │ ┌────────────┐ ┌────────────┐ ┌──────────────┐ │ │ │
│ │ │ │ safeStorage│ │ pino │ │ Search │ │ │ │
│ │ │ │ (Secrets) │ │ (Logs) │ │ (FTS5) │ │ │ │
│ │ │ └────────────┘ └────────────┘ └──────────────┘ │ │ │
│ │ └──────────────────────────────────────────────────────┘ │ │
│ │ ┌──────────────────────────────────────────────────────┐ │ │
│ │ │ IPC Handlers & Event Emitters │ │ │
│ │ └──────────────────────────────────────────────────────┘ │ │
│ └────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
3.2 Process Model
Process Responsibility
Main Process (Node.js) MQTT engine, SQLite, file I/O, export writers, secret storage, logging, search
Renderer Process (Chromium) Next.js UI, user interactions, rendering, local UI state
Preload Script Secure bridge between renderer and main via contextBridge
Utility Process (optional) Heavy computation (schema inference, diff) — spawned by main
3.3 Next.js Configuration

# Configuration Value

AC-001 output 'export' (static export)
AC-002 distDir 'out'
AC-003 images.unoptimized true
AC-004 trailingSlash true
AC-005 reactStrictMode true
AC-006 assetPrefix './' (relative paths for file://)
AC-007 Router App Router (/app)
AC-008 Rendering Client-side only ('use client')
AC-009 Bundler Turbopack (dev), Webpack (build)
3.4 Project Structure
text
unimq/
├── electron/
│ ├── main.ts # Electron main process entry
│ ├── preload.ts # contextBridge API
│ ├── ipc/
│ │ ├── connection.ipc.ts
│ │ ├── subscription.ipc.ts
│ │ ├── publish.ipc.ts
│ │ ├── search.ipc.ts
│ │ ├── export.ipc.ts
│ │ ├── tree.ipc.ts
│ │ ├── settings.ipc.ts
│ │ ├── secrets.ipc.ts
│ │ └── workspace.ipc.ts
│ ├── backend/
│ │ ├── mqtt/
│ │ │ ├── engine.ts # MQTT.js wrapper
│ │ │ ├── connection.ts
│ │ │ ├── subscription.ts
│ │ │ ├── publisher.ts
│ │ │ └── ring-buffer.ts
│ │ ├── db/
│ │ │ ├── sqlite.ts # better-sqlite3 instance
│ │ │ ├── migrations.ts
│ │ │ ├── messages.repo.ts
│ │ │ ├── profiles.repo.ts
│ │ │ ├── workspaces.repo.ts
│ │ │ └── settings.repo.ts
│ │ ├── export/
│ │ │ ├── ndjson-writer.ts
│ │ │ ├── rotation.ts
│ │ │ └── backpressure.ts
│ │ ├── search/
│ │ │ └── fts.ts
│ │ ├── tree/
│ │ │ └── tree-builder.ts
│ │ ├── secrets/
│ │ │ └── keychain.ts # safeStorage wrapper
│ │ ├── analytics/
│ │ │ └── stats.ts
│ │ ├── diff/
│ │ │ └── payload-diff.ts
│ │ └── schema/
│ │ └── schema-inferrer.ts
│ ├── logger/
│ │ └── pino.ts
│ └── types/
│ └── ipc.ts # Shared IPC types
├── src/ # Next.js renderer
│ ├── app/
│ │ ├── layout.tsx
│ │ ├── page.tsx
│ │ ├── connections/
│ │ ├── workspace/
│ │ ├── search/
│ │ ├── export/
│ │ ├── settings/
│ │ └── logs/
│ ├── components/
│ │ ├── ui/ # shadcn/ui
│ │ ├── topic-tree/
│ │ ├── message-viewer/
│ │ ├── publish-panel/
│ │ └── export/
│ ├── lib/
│ │ ├── ipc.ts # Typed IPC wrapper
│ │ ├── stores/ # Zustand stores
│ │ ├── hooks/
│ │ └── utils/
│ ├── types/
│ └── styles/
├── next.config.js
├── tailwind.config.ts
├── tsconfig.json
├── electron-builder.yml
└── package.json
3.5 Electron ↔ Next.js Integration

# Integration Point Mechanism

INT-001 Renderer → Main command window.unimq.invoke('channel', payload)
INT-002 Main → Renderer event window.unimq.on('event', handler)
INT-003 Streaming data Batched IPC events (60 Hz)
INT-004 File dialogs dialog.showSaveDialog / showOpenDialog
INT-005 OS notifications Electron Notification API
INT-006 Secret storage safeStorage in main process
INT-007 Window controls Electron BrowserWindow API
3.6 Security Model

# Setting Value

SEC-001 contextIsolation true
SEC-002 nodeIntegration false
SEC-003 sandbox true (renderer)
SEC-004 webSecurity true
SEC-005 allowRunningInsecureContent false
SEC-006 CSP default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:;
SEC-007 Preload API Whitelisted channels only
SEC-008 Navigation Blocked to external URLs
SEC-009 window.open Denied
SEC-010 Remote module Disabled 4. Users & Roles
4.1 User Types
Role Description
IoT Developer Tests and debugs MQTT devices
Backend Engineer Inspects message flows on MQTT brokers
System Administrator Monitors production MQTT topics
Hobbyist / Educator Learns MQTT concepts
4.2 Access Model
Single-user desktop application.

No login screen.

No application-level authentication.

All features are available to the local OS user.

MQTT broker credentials are entered per connection profile (broker-side auth only).

OS-level user session is the only identity boundary.

4.3 Permission Matrix
Capability All Users
Create/edit MQTT connections ✅
Connect / disconnect ✅
Subscribe / unsubscribe ✅
Publish messages ✅
View topic tree ✅
View message stream ✅
Search topics and payloads ✅
Export NDJSON ✅
Save/load profiles ✅
Modify settings ✅
Clear history ✅
Delete all data ✅ (requires typed confirmation)
4.4 Restricted Actions
Action Restriction
Delete all data Requires typed confirmation
Clear message history Requires confirmation
Stop live export Requires confirmation
Delete connection profile Requires confirmation 5. Functional Requirements
5.1 MQTT Connection
Feature Name: MQTT Connection Manager

Objective: Allow users to create, save, and manage MQTT broker connections without any application login.

User Flow:

User opens UniMQ.

User clicks "New Connection".

User fills connection form.

User clicks Connect.

Connection status updates in real time.

On success, user can subscribe.

Functional Requirements:

ID Requirement
FR-CON-001 Support MQTT 3.1.1
FR-CON-002 Support MQTT 5.0
FR-CON-003 Support TCP transport
FR-CON-004 Support TLS transport
FR-CON-005 Support WebSocket transport
FR-CON-006 Support Secure WebSocket transport
FR-CON-007 Support username/password (broker-side)
FR-CON-008 Support client certificate authentication (broker-side)
FR-CON-009 Support client ID input or auto-generate
FR-CON-010 Support keep-alive configuration
FR-CON-011 Support clean session toggle
FR-CON-012 Support auto-reconnect with configurable interval
FR-CON-013 Support multiple simultaneous connections
FR-CON-014 Support connection profile save
FR-CON-015 Support connection profile edit
FR-CON-016 Support connection profile delete
FR-CON-017 Support connection profile import (JSON)
FR-CON-018 Support connection profile export (JSON)
FR-CON-019 Support connection duplicate
FR-CON-020 Display connection status (Disconnected, Connecting, Connected, Reconnecting, Error)
FR-CON-021 Display last error message
FR-CON-022 Support disconnect
FR-CON-023 Support manual reconnect
FR-CON-024 Store passwords encrypted via Electron safeStorage
FR-CON-025 All connection state managed in main process, UI is reactive
Inputs:

Profile name

Broker URL

Port

Protocol version (3.1.1 / 5.0)

Transport (TCP / TLS / WS / WSS)

Client ID

Username / password

TLS cert / key / CA

Keep-alive (seconds)

Clean session flag

Auto-reconnect toggle

Reconnect interval

Outputs:

Connection status

Error messages

Connection log entries

Active session info

Actions:

Create profile

Edit profile

Delete profile

Duplicate profile

Import profile

Export profile

Connect

Disconnect

Reconnect

Validations:

Profile name required, unique

Broker URL valid (host or IP)

Port 1–65535

Client ID non-empty (or auto-generated)

Keep-alive positive integer

Reconnect interval positive integer

TLS files exist and readable if TLS enabled

Username required if password provided

Success Scenarios:

Connection established within 5 seconds

Status shows Connected

Profile saved and reloaded after restart

Failure Scenarios:

Invalid URL → error

Auth failure → error

TLS failure → error

Broker unreachable → error

Port blocked → error

Error Handling:

Inline error in connection panel

Toast error

Log in connection log

No crash

Edge Cases:

Duplicate client ID → broker disconnects prior session

Rapid connect/disconnect

Network drop mid-session → auto-reconnect

TLS cert expired

Broker requires MQTT 5 but user selected 3.1.1

Unicode in profile name

Acceptance Criteria:

Given valid broker settings, When user clicks Connect, Then status becomes Connected within 5 seconds.

Given a saved profile, When app restarts, Then profile is restored.

Given network drop, When auto-reconnect enabled, Then reconnection attempts occur.

Electron/Next.js Implementation Notes:

Connection form: React Hook Form + Zod

State: Zustand useConnectionStore

Renderer calls window.unimq.invoke('mqtt:connect', { config })

Main process (Node.js) uses MQTT.js to connect

Main emits mqtt:status events consumed via window.unimq.on

Credentials encrypted with safeStorage.encryptString before SQLite persistence

5.2 Subscribe
Feature Name: Topic Subscription

Objective: Subscribe to one or more topics with wildcards.

User Flow:

User selects a connection.

User enters topic filter.

User selects QoS.

User clicks Subscribe.

Subscription appears in subscription list.

Messages begin flowing.

Functional Requirements:

ID Requirement
FR-SUB-001 Subscribe to single topic
FR-SUB-002 Subscribe to multiple topics
FR-SUB-003 Support wildcards (+ and #)
FR-SUB-004 Support QoS 0, 1, 2
FR-SUB-005 Support unsubscribe
FR-SUB-006 Support unsubscribe all
FR-SUB-007 Support re-subscribe on reconnect
FR-SUB-008 Display subscription list per connection
FR-SUB-009 Display subscription status
FR-SUB-010 Support subscription enable/disable
FR-SUB-011 Support subscription export/import
FR-SUB-012 Support saved subscription sets
Inputs:

Topic filter

QoS

Connection ID

Outputs:

Subscription list

Message stream

Topic tree updates

Actions:

Subscribe

Unsubscribe

Unsubscribe all

Enable/disable subscription

Save subscription set

Validations:

Topic filter non-empty

Topic filter syntax valid

QoS 0, 1, or 2

No duplicate active subscription on same connection

Success Scenarios:

Subscription accepted by broker

Messages appear in viewer

Topic tree updates

Failure Scenarios:

Invalid topic → error

Broker rejects subscription → error

Not connected → error

Error Handling:

Inline error

Toast error

Log

Edge Cases:

Subscribe while disconnected

Duplicate subscription

Overlapping wildcards

Very high-frequency topics

Broker limits subscription count

Acceptance Criteria:

Given connected client, When user subscribes, Then messages appear in real time.

Given subscription, When connection drops and reconnects, Then subscription is restored.

Electron/Next.js Implementation Notes:

Renderer calls window.unimq.invoke('mqtt:subscribe', { connectionId, topic, qos })

Main process uses MQTT.js client.subscribe()

Incoming messages pushed via mqtt:message IPC events (batched at 60 Hz)

Subscriptions persisted in SQLite; auto-restored on reconnect

5.3 Topic Tree
Feature Name: Live Topic Tree

Objective: Display a live hierarchical tree of all topics observed from subscriptions, with real-time updates.

User Flow:

Subscriptions receive messages.

Topic tree auto-populates.

User expands/collapses nodes.

User clicks a topic.

Publish panel auto-fills topic.

Functional Requirements:

ID Requirement
FR-TT-001 Build hierarchical tree from topic strings
FR-TT-002 Auto-populate on first message
FR-TT-003 Update in real time
FR-TT-004 Support expand/collapse
FR-TT-005 Support expand all / collapse all
FR-TT-006 Support topic node selection
FR-TT-007 Support click → auto-fill publish panel
FR-TT-008 Display message count per node
FR-TT-009 Display last message timestamp per node
FR-TT-010 Display retained message indicator
FR-TT-011 Support topic bookmarking
FR-TT-012 Support topic filter (local)
FR-TT-013 Support topic search (tree-aware)
FR-TT-014 Support context menu (copy topic, publish, bookmark)
FR-TT-015 Virtualized rendering for large trees
FR-TT-016 Support multi-select
FR-TT-017 Support topic tree export (JSON)
FR-TT-018 Display QoS indicator per node
FR-TT-019 Support tree color coding by activity
Inputs:

Incoming messages

User interactions

Outputs:

Rendered tree

Node metadata

Updated counts

Actions:

Expand/collapse

Select

Click → auto-fill

Bookmark

Copy topic

Export tree

Validations:

Topic segments non-empty

No invalid characters

Success Scenarios:

Tree populates as messages arrive

Clicking topic auto-fills publish panel

Search filters tree

Failure Scenarios:

Rendering lag under high load → virtual scrolling kicks in

Edge Cases:

Empty topic segments

Very deep topic trees (>50 levels)

Very wide trees (>10,000 siblings)

Rapid topic churn

Unicode topics

Acceptance Criteria:

Given incoming messages, When received, Then tree updates in real time.

Given topic node, When clicked, Then publish panel auto-fills topic.

Given >10,000 topics, When rendered, Then UI remains responsive (≥30 FPS).

Electron/Next.js Implementation Notes:

Tree built in main process (tree-builder.ts), sent to renderer as batched deltas

Rendered with custom virtualized tree (TanStack Virtual)

Tree state in Zustand useTopicTreeStore

Updates throttled to 60 Hz via requestAnimationFrame batching

Heatmap overlay computed in main process, sent as metadata per node

5.4 Message Viewer
Feature Name: Real-Time Message Viewer

Objective: Display incoming messages in real time with rich formatting and metadata.

User Flow:

Messages arrive from subscriptions.

Viewer appends messages.

User selects a message.

Detail panel shows full payload.

Functional Requirements:

ID Requirement
FR-MV-001 Display messages in real time
FR-MV-002 Display topic, payload, QoS, retain, timestamp
FR-MV-003 Support payload format: Plain Text, JSON, HEX, Base64
FR-MV-004 Support JSON pretty-print and collapse
FR-MV-005 Support message selection
FR-MV-006 Support message detail drawer
FR-MV-007 Support copy topic
FR-MV-008 Support copy payload
FR-MV-009 Support copy full message (JSON)
FR-MV-010 Support message filtering
FR-MV-011 Support message sorting
FR-MV-012 Support message pagination
FR-MV-013 Support virtualized scrolling
FR-MV-014 Support pause/resume live stream
FR-MV-015 Support clear viewer
FR-MV-016 Support per-topic message view
FR-MV-017 Support multi-select
FR-MV-018 Support bulk export of selected
FR-MV-019 Support message replay to publish panel
FR-MV-020 Display message size
FR-MV-021 Display MQTT 5 properties when present
Inputs:

Incoming messages

User interactions

Outputs:

Rendered message list

Detail panel

Copy/export actions

Actions:

Select

Copy

Export

Replay

Pause/resume

Clear

Validations:

Payload format valid for selected rendering

Success Scenarios:

Messages appear in real time

Detail panel shows full payload

Copy actions work

Failure Scenarios:

Malformed JSON → fallback to text

Huge payload → truncate with option to view

Edge Cases:

Binary payloads

Very large payloads (>1 MB)

Unicode payloads

Rapid message streams

Duplicate messages

Acceptance Criteria:

Given incoming message, When received, Then appears in viewer within 100 ms.

Given JSON payload, When viewed, Then pretty-printed.

Given binary payload, When viewed, Then HEX/Base64 shown.

Electron/Next.js Implementation Notes:

Message list virtualized with TanStack Virtual

Payload rendering split into client components (PayloadViewer, JsonViewer, HexViewer)

Monaco Editor lazy-loaded via next/dynamic for large JSON

Main process holds ring buffer; renderer pulls pages via mqtt:getHistory

Real-time appends via IPC events; UI batches with useDeferredValue

5.5 Message History
Feature Name: Bounded Message History

Objective: Store a bounded number of messages per topic, per connection, and globally, with SQLite persistence.

Functional Requirements:

ID Requirement
FR-MH-001 Configurable history size N (default 50, max 10,000)
FR-MH-002 Per-topic history
FR-MH-003 Per-connection history
FR-MH-004 Global history
FR-MH-005 SQLite persistence
FR-MH-006 Clear history action
FR-MH-007 Search history
FR-MH-008 Filter history
FR-MH-009 Export history
Validations:

N positive integer, ≤ 10,000

Edge Cases:

History full → oldest removed

Persistence enabled → write to SQLite

App crash → recover persisted history

Acceptance Criteria:

Given history size 50, When 51st message arrives, Then oldest removed.

Given persistence enabled, When app restarts, Then history restored.

Electron/Next.js Implementation Notes:

History stored in main process ring buffer + better-sqlite3

UI queries via window.unimq.invoke('mqtt:getHistory', { filters }) with pagination

No message data stored in browser memory beyond visible window

Zustand store holds only IDs and metadata for rendering

5.6 Topic Search
Feature Name: Topic & Payload Search

Objective: Search across topics and payloads in history and live stream.

User Flow:

User types in search box.

Results filter live.

User can filter by QoS, retain, time, connection.

User can jump to topic in tree.

Functional Requirements:

ID Requirement
FR-SRCH-001 Search by topic
FR-SRCH-002 Search by payload
FR-SRCH-003 Search by topic + payload (combined)
FR-SRCH-004 Regex search
FR-SRCH-005 Case sensitivity toggle
FR-SRCH-006 Filter by QoS
FR-SRCH-007 Filter by retain
FR-SRCH-008 Filter by time range
FR-SRCH-009 Filter by connection
FR-SRCH-010 Filter by topic wildcard
FR-SRCH-011 Highlight matches
FR-SRCH-012 Jump to topic in tree
FR-SRCH-013 Search result count
FR-SRCH-014 Saved searches
FR-SRCH-015 Search history dropdown
Acceptance Criteria:

Given search input, When user types, Then matching messages displayed within 200 ms.

Given regex search, When invalid regex, Then error shown.

Given filter, When applied, Then results filtered accordingly.

Electron/Next.js Implementation Notes:

Search executed in main process over SQLite FTS5

Debounced input (useDebounce) + URL state via useSearchParams

Results virtualized with TanStack Virtual

Saved searches persisted in SQLite via IPC command

5.7 Live NDJSON Export
Feature Name: Real-Time NDJSON Streaming Export

Objective: Stream all incoming messages to a user-selected NDJSON file in real time.

User Flow:

User opens Export panel.

User selects file path.

User configures filters (optional).

User clicks Start Export.

Messages append to file in real time.

User can stop export.

Functional Requirements:

ID Requirement
FR-EXP-001 User selects export file path
FR-EXP-002 Real-time appending
FR-EXP-003 Configurable flush interval (default 1s)
FR-EXP-004 File rotation by size (default 100 MB)
FR-EXP-005 Crash safety (write-ahead)
FR-EXP-006 Backpressure handling
FR-EXP-007 Stop export action
FR-EXP-008 Auto-start export on connect (optional)
FR-EXP-009 Export filter by topic
FR-EXP-010 Export filter by QoS
FR-EXP-011 Export filter by retain
FR-EXP-012 Export filter by payload regex
FR-EXP-013 Export metadata per line (topic, QoS, retain, timestamp, payload, size)
FR-EXP-014 Export file naming template
FR-EXP-015 Export status display (lines written, bytes, rate)
FR-EXP-016 Export error handling (disk full, permission)
FR-EXP-017 Export resume after app restart
FR-EXP-018 Export pause/resume
FR-EXP-019 Multiple concurrent exports
FR-EXP-020 Export file rotation naming
Inputs:

File path

Flush interval

Rotation size

Filters (topic, QoS, retain, payload regex)

Auto-start toggle

Outputs:

NDJSON file

Export status

Error messages

Actions:

Start export

Stop export

Pause export

Resume export

Configure export

Validations:

File path writable

Disk space sufficient

Flush interval positive

Rotation size positive

Success Scenarios:

Messages appended in real time

File readable as NDJSON

Rotation works at size threshold

Failure Scenarios:

Disk full → stop export, notify

Permission denied → error

Invalid path → error

Error Handling:

Toast + OS notification

Log

Preserve partial file

Edge Cases:

Disk full mid-write

App crash mid-write

High message rate → backpressure

File deleted while exporting

File locked by another process

Rotation during high throughput

Acceptance Criteria:

Given export enabled, When message arrives, Then appended to NDJSON within flush interval.

Given disk full, When write fails, Then export stops and user notified.

Given rotation size reached, When exceeded, Then new file created.

Electron/Next.js Implementation Notes:

Export engine runs in main process (Node.js fs.createWriteStream)

UI sends config via window.unimq.invoke('export:start', { config })

Status events pushed via export:status at 4 Hz

File path selected via Electron dialog.showSaveDialog

No file data passes through renderer — avoids memory pressure

5.8 Publish Panel
Feature Name: Publish Panel

Objective: Publish messages to topics with dynamic topic auto-fill from the topic tree.

Functional Requirements:

ID Requirement
FR-PUB-001 Publish to topic
FR-PUB-002 Support QoS 0, 1, 2
FR-PUB-003 Support retain flag
FR-PUB-004 Support payload format: Plain Text, JSON, HEX, Base64
FR-PUB-005 Support MQTT 5 properties
FR-PUB-006 Support topic auto-fill from topic tree
FR-PUB-007 Support payload templates
FR-PUB-008 Support save/load publish presets
FR-PUB-009 Support publish history
FR-PUB-010 Support quick re-publish
FR-PUB-011 Support publish confirmation
FR-PUB-012 Support payload validation (JSON schema optional)
Acceptance Criteria:

Given topic selected in tree, When clicked, Then publish panel auto-fills topic.

Given valid publish, When sent, Then message appears in viewer (if subscribed).

Electron/Next.js Implementation Notes:

Monaco Editor for JSON payload editing

Zod schema validation for payload

Zustand usePublishStore for form state and auto-fill

Renderer calls window.unimq.invoke('mqtt:publish', { ... })

5.9 Payload Viewer
Feature Name: Multi-Format Payload Viewer

Objective: Render payloads in multiple formats with rich visualization.

Functional Requirements:

ID Requirement
FR-PV-001 Plain Text view
FR-PV-002 JSON view (pretty, collapsible)
FR-PV-003 HEX view
FR-PV-004 Base64 view
FR-PV-005 Binary size display
FR-PV-006 Copy payload
FR-PV-007 Download payload
FR-PV-008 Payload diff view (compare two messages)
FR-PV-009 JSON path extraction
FR-PV-010 Auto-detect JSON
Acceptance Criteria:

Given JSON payload, When viewed, Then pretty-printed and collapsible.

Given binary payload, When viewed, Then HEX and Base64 available.

Electron/Next.js Implementation Notes:

next/dynamic lazy-loads Monaco only for JSON payloads > 10 KB

React components split per view mode (Text/JSON/HEX/Base64/Diff)

Diff view uses diff (jsdiff) with JSON-aware highlighting

5.10 Settings
Feature Name: Settings

Objective: Configure global application settings.

Functional Requirements:

ID Requirement
FR-SET-001 Configure history size
FR-SET-002 Configure persistence
FR-SET-003 Configure theme (dark/light)
FR-SET-004 Configure notifications
FR-SET-005 Configure export defaults
FR-SET-006 Configure client defaults
FR-SET-007 Configure auto-reconnect defaults
FR-SET-008 Reset to defaults
FR-SET-009 Export/import settings
Acceptance Criteria:

Given settings changed, When saved, Then persist across restarts.

Electron/Next.js Implementation Notes:

Theme via next-themes with class-based dark mode

Settings loaded from main process on boot via window.unimq.invoke('settings:get')

Settings form with React Hook Form + Zod

5.11 Unique Features (Phase 1 Differentiators)
5.11.1 Live Topic Activity Heatmap
Objective: Visual heat overlay on topic tree showing message rate per topic.

Requirement: Color-code topic nodes by message frequency (cold → hot).

Acceptance: Given live messages, When tree rendered, Then nodes color-coded by rate.

5.11.2 Payload Diff Viewer
Objective: Compare two messages on the same topic to see what changed.

Requirement: Side-by-side diff with JSON-aware highlighting.

Acceptance: Given two messages, When diff opened, Then differences highlighted.

5.11.3 Auto JSON Schema Detection
Objective: Automatically infer JSON schema from observed payloads.

Requirement: Display inferred schema per topic.

Acceptance: Given JSON messages, When schema viewed, Then inferred schema shown.

5.11.4 Topic Bookmarking & Favorites
Objective: Bookmark frequently used topics.

Requirement: Star topics; filter to favorites.

Acceptance: Given bookmarked topic, When filter applied, Then only favorites shown.

5.11.5 Real-Time Topic Subscription Presets
Objective: Save groups of topic filters as presets.

Requirement: Apply preset → subscribes to all filters.

Acceptance: Given preset, When applied, Then all filters subscribed.

5.11.6 Message Replay
Objective: Replay a historical message to publish panel or broker.

Requirement: Select message → Replay.

Acceptance: Given historical message, When replay clicked, Then payload loaded and optionally published.

5.11.7 Payload Transformation Preview
Objective: Preview JSONPath / regex transformations before exporting.

Requirement: Define transform → preview output.

Acceptance: Given transform, When preview, Then transformed output shown.

5.11.8 Correlation View
Objective: Correlate request/response topics visually.

Requirement: Match topics by common identifier (e.g., req/+/id ↔ res/+/id).

Acceptance: Given correlated topics, When view opened, Then pairs shown.

5.11.9 Saved Workspaces
Objective: Save and restore full session (connections, subscriptions, layout).

Requirement: Save workspace → restore later.

Acceptance: Given saved workspace, When loaded, Then full session restored.

5.11.10 Connection Health Dashboard
Objective: Show connection health metrics per broker.

Requirement: Uptime, reconnect count, messages/sec, bytes/sec.

Acceptance: Given connected broker, When dashboard viewed, Then metrics shown.

5.11.11 Topic Alias Resolver
Objective: Resolve MQTT 5 topic aliases to full topic names.

Requirement: Display resolved topic names.

Acceptance: Given topic alias message, When viewed, Then resolved topic shown.

5.11.12 Intelligent Export Filtering
Objective: Export only messages matching saved filters.

Requirement: Named export filters.

Acceptance: Given named filter, When export starts, Then only matching messages exported.

5.11.13 Global Command Palette
Objective: Keyboard-driven access to all actions.

Requirement: Ctrl/Cmd + K opens command palette.

Acceptance: Given palette open, When action typed, Then action executes.

5.11.14 Message Pinning
Objective: Pin important messages for reference.

Requirement: Pin message → persists across sessions.

Acceptance: Given pinned message, When app restarts, Then pin remains.

5.11.15 Real-Time Statistics Overlay
Objective: Show live msg/sec, bytes/sec, topic count.

Requirement: Always-visible overlay.

Acceptance: Given live stream, When viewed, Then stats update in real time.

6. Business Rules
   6.1 Validation Rules
   ID Rule
   BR-V-001 Profile names must be unique
   BR-V-002 Port must be 1–65535
   BR-V-003 History size must be 1–10,000
   BR-V-004 All required fields must be filled
   BR-V-005 File paths must be writable
   BR-V-006 Topic filters must be syntactically valid
   BR-V-007 QoS must be 0, 1, or 2
   BR-V-008 Regex must be valid
   6.2 Calculation Rules
   ID Rule
   BR-C-001 Message rate = messages / second
   BR-C-002 Byte rate = bytes / second
   BR-C-003 History count = number of stored messages
   6.3 Status Rules
   ID Rule
   BR-S-001 Connection: Disconnected → Connecting → Connected → Reconnecting → Disconnected
   BR-S-002 Export: Stopped → Running → Paused → Stopped → Error
   BR-S-003 Subscription: Active / Inactive / Error
   6.4 Approval Rules
   ID Rule
   BR-A-001 Destructive actions require confirmation
   BR-A-002 Delete-all requires typed confirmation
   6.5 Workflow Rules
   ID Rule
   BR-W-001 Messages route to topic tree, message viewer, and export
   BR-W-002 Subscriptions restored after reconnect
   BR-W-003 Export appends NDJSON per message
   6.6 Data Rules
   ID Rule
   BR-DT-001 History bounded by N
   BR-DT-002 Persistence optional
   BR-DT-003 Export appends NDJSON
   BR-DT-004 Passwords encrypted via safeStorage
   6.7 Notification Rules
   ID Rule
   BR-N-001 Notify on connection drop
   BR-N-002 Notify on export failure
   BR-N-003 Notify on disk full
   BR-N-004 Notify on broker error
   6.8 Exception Rules
   ID Rule
   BR-E-001 On crash, recover persisted state
   BR-E-002 On network failure, retry if configured
   BR-E-003 On disk full, stop export and notify
7. Client Rules & Requirements
   Phase 1 is a generic product. No client-specific rules are required beyond what is defined in this PRD.
8. End-to-End Workflows
   8.1 Connect Workflow
   text
   User → Next.js UI (Connection Form) → window.unimq.invoke('mqtt:connect') → Main Process → MQTT.js → Broker → Status event → Zustand → UI
   Alternate: Auto-reconnect on drop → Reconnecting → Connected
   Failure: Broker unreachable → Error → UI error

8.2 Subscribe Workflow
text
User → Next.js UI (Subscribe Form) → window.unimq.invoke('mqtt:subscribe') → Main Process → MQTT.js → Broker → Ack → UI
Alternate: Re-subscribe on reconnect
Failure: Invalid topic → Error → UI error

8.3 Message Receive Workflow
text
Broker → MQTT.js (main) → Ring Buffer + SQLite → Batched IPC event → Zustand → Next.js UI (Tree + Viewer)
↓
NDJSON Writer → Disk
Alternate: History persistence → SQLite
Failure: SQLite locked → Retry → Log

8.4 Search Workflow
text
User → Next.js UI (Search) → window.unimq.invoke('search:query') → Main Process (SQLite FTS5) → Results → UI
Failure: Invalid regex → Error → UI error

8.5 Export Workflow
text
User → Next.js UI (Export) → window.unimq.invoke('export:start') → Main Process (Node fs stream) → NDJSON → Disk
↓
Status events → UI
Alternate: Rotation at size threshold → New file
Failure: Disk full → Stop → Notify → UI

8.6 Publish Workflow
text
User → Next.js UI (Publish) → window.unimq.invoke('mqtt:publish') → Main Process → MQTT.js → Broker → Ack → UI
Alternate: Topic auto-filled from tree
Failure: Not connected → Error → UI error

9. UI/UX Requirements
   9.1 Pages/Screens (Next.js App Router)

# Route Screen Rendering

1 /connections Connection Manager Client component
2 /connections/new Connection Form Client component
3 /connections/[id] Connection Detail Client component
4 /workspace Main Workspace (tree + viewer + publish) Client component
5 /search Search Client component
6 /export Export Client component
7 /settings Settings Client component
8 /logs Logs Client component
9 /workspaces Saved Workspaces Client component
10 Global Command Palette (modal) Client component
Note: All routes are client-rendered ('use client'). The root layout is a server component that sets up providers, but all interactive pages are client components. Static export generates HTML shells for each route.

9.2 Components
Sidebar (connections, workspaces)

Topic tree panel

Message viewer table

Message detail drawer

Publish panel

Search bar

Filters

Export status bar

Statistics overlay

Toast notifications (sonner)

Command palette (cmdk)

Modals for confirmations (shadcn Dialog)

9.3 Forms
Connection form

Subscribe form

Publish form

Export form

Settings form

9.4 Fields
Text inputs

Number inputs

Dropdowns (shadcn Select)

Toggles (shadcn Switch)

File pickers (Electron dialog via IPC)

JSON editor (Monaco)

Date/time pickers

9.5 Buttons/Actions
Connect / Disconnect

Subscribe / Unsubscribe

Publish

Search

Export / Stop Export

Save / Reset

Bookmark

Replay

9.6 Tables
Sortable columns

Filterable columns

Pagination

Virtual scrolling

Row selection

Bulk actions

9.7 Filters
Topic

Payload

QoS

Retain

Time

Connection

Bookmarked

9.8 Search
Global search

Per-panel search

Regex

Case sensitivity

Saved searches

9.9 Sorting
Ascending / descending

Multi-column

9.10 Pagination
Page size selector

Page navigation

Total count

9.11 Modals/Drawers
Confirmation modals

Message detail drawer

Form modals

9.12 Empty States
No connections

No messages

No search results

No bookmarks

9.13 Loading States
Skeleton loaders

Spinners

Progress bars

9.14 Error States
Inline errors

Toast errors

Error pages (error.tsx)

9.15 Success Messages
Toast success

Inline success

9.16 Confirmation Messages
Delete confirmation

Stop export confirmation

Clear history confirmation

9.17 Permission-Based UI Behavior
Single-user: all UI visible

9.18 Electron/Next.js UI Notes

# Note

UI-N-001 All interactive pages use 'use client' directive
UI-N-002 Root layout is a server component with providers
UI-N-003 next-themes for dark/light mode
UI-N-004 next/font for local font loading (offline-safe)
UI-N-005 next/dynamic for lazy-loading Monaco Editor
UI-N-006 loading.tsx for route-level loading states
UI-N-007 error.tsx for route-level error boundaries
UI-N-008 No next/image optimization (unoptimized for static export)
UI-N-009 Route prefetching disabled (all routes local)
UI-N-010 useSearchParams wrapped in Suspense boundaries
UI-N-011 Custom title bar (frameless window) with native controls
UI-N-012 Drag regions defined for window movement 10. API & Integration Requirements
10.1 IPC Channels (Main ↔ Renderer)

# Channel Direction Purpose Payload

1 mqtt:connect R→M Connect MQTT { config }
2 mqtt:disconnect R→M Disconnect { connectionId }
3 mqtt:subscribe R→M Subscribe { connectionId, topic, qos }
4 mqtt:unsubscribe R→M Unsubscribe { connectionId, topic }
5 mqtt:publish R→M Publish { connectionId, topic, payload, qos, retain }
6 mqtt:getHistory R→M Fetch history { filters, page }
7 mqtt:status M→R Status change { connectionId, status, error? }
8 mqtt:message M→R New messages { messages[] } (batched)
9 mqtt:treeUpdate M→R Tree deltas { nodes[] } (batched)
10 mqtt:stats M→R Live metrics { msgPerSec, bytesPerSec, topicCount }
11 search:query R→M Search { query, filters }
12 search:results M→R Search results { results[] }
13 search:save R→M Save search { name, query, filters }
14 export:start R→M Start export { config }
15 export:stop R→M Stop export { exportId }
16 export:pause R→M Pause export { exportId }
17 export:resume R→M Resume export { exportId }
18 export:status M→R Export status { exportId, state, lines, bytes, rate }
19 profile:save R→M Save profile { profile }
20 profile:list R→M List profiles {}
21 profile:delete R→M Delete profile { profileId }
22 profile:import R→M Import profile { json }
23 profile:export R→M Export profile { profileId }
24 settings:get R→M Get settings {}
25 settings:save R→M Save settings { settings }
26 workspace:save R→M Save workspace { workspace }
27 workspace:load R→M Load workspace { workspaceId }
28 workspace:list R→M List workspaces {}
29 bookmark:add R→M Bookmark topic { topic }
30 bookmark:remove R→M Remove bookmark { topic }
31 bookmark:list R→M List bookmarks {}
32 pin:add R→M Pin message { messageId }
33 pin:remove R→M Unpin message { messageId }
34 pin:list R→M List pins {}
35 diff:messages R→M Diff two messages { msgIdA, msgIdB }
36 schema:infer R→M Infer JSON schema { topic }
37 secret:store R→M Store secret { key, value }
38 secret:get R→M Retrieve secret { key }
39 secret:delete R→M Delete secret { key }
40 dialog:openFile R→M Open file dialog { filters }
41 dialog:saveFile R→M Save file dialog { defaultPath }
42 notification:show R→M Show OS notification { title, body }
43 system:notification M→R System notification { type, message }
44 log:write R→M Write log entry { level, message }
45 log:stream M→R Stream logs { entry }
10.2 External Integrations

# Integration Purpose Required

1 MQTT broker (3.1.1 / 5.0) Message source Yes
2 Electron safeStorage Credential encryption Yes
3 Electron Notification User alerts Yes
4 Node.js fs NDJSON export Yes
10.3 Authentication/Authorization
No app-level auth

MQTT broker credentials per profile

Credentials encrypted via Electron safeStorage

10.4 Error Handling
Standard error codes from main process

Error messages surfaced via IPC events

Retry policies in main process

10.5 Electron/Next.js API Notes

# Note

API-N-001 No Next.js API routes — all backend via IPC
API-N-002 No server actions — static export only
API-N-003 lib/ipc.ts wraps all invoke calls with typing
API-N-004 lib/events.ts wraps all on calls with cleanup
API-N-005 TanStack Query used for caching IPC command results
API-N-006 Mutations invalidate relevant queries
API-N-007 All IPC channels declared in shared types/ipc.ts 11. Data Requirements
11.1 Entities (SQLite via better-sqlite3)
Entity Fields Relationships
ConnectionProfile id, name, url, port, protocol, transport, clientId, username, encryptedPassword, tls, keepAlive, cleanSession, autoReconnect, reconnectInterval Has many Subscriptions
Subscription id, connectionId, topicFilter, qos, enabled Belongs to Connection
Message id, connectionId, topic, payload, qos, retain, timestamp, size, properties Belongs to Connection
MessageFTS topic, payload, messageId Virtual (FTS5)
Bookmark id, topic, createdAt —
ExportConfig id, path, filters, flushInterval, rotationSize, autoStart —
ExportStatus id, linesWritten, bytesWritten, rate, state —
Workspace id, name, connections, subscriptions, layout —
Settings key, value —
PinnedMessage id, messageId, pinnedAt —
SavedSearch id, name, query, filters —
11.2 Required/Optional Fields
IDs required

Names required

Config fields required

Optional fields marked

11.3 Validation Rules
Per entity as defined in Section 5

11.4 Statuses
Connection: Disconnected, Connecting, Connected, Reconnecting, Error

Subscription: Active, Inactive, Error

Export: Stopped, Running, Paused, Error

11.5 Data Lifecycle
Create → Update → Delete

History bounded

Persistence

Export appends

11.6 Audit Requirements
Log connection events

Log subscription changes

Log export events

Log errors

11.7 Data Retention
Config: indefinite

Messages: bounded by N

Logs: configurable (default 7 days)

Exports: user-managed

11.8 Electron/Next.js Data Handling Notes

# Note

DATA-N-001 No message data stored in browser localStorage
DATA-N-002 Zustand stores hold only UI state and metadata
DATA-N-003 All persistence via main process → SQLite
DATA-N-004 Secrets via Electron safeStorage
DATA-N-005 Settings stored in SQLite, loaded on boot
DATA-N-006 SQLite file located in app.getPath('userData')
DATA-N-007 WAL mode enabled for concurrency 12. Notifications
12.1 Notification Types

# Type Trigger Recipient Content Failure/Retry

1 In-app toast Action success/failure User Message N/A
2 In-app alert Connection drop User Broker, reason N/A
3 In-app alert Export failure User Path, error N/A
4 In-app alert Disk full User Disk info N/A
5 OS notification Connection drop User Broker N/A
6 OS notification Export failure User Path N/A
7 System tray Status change User Status N/A
12.2 Email Notifications
Not in Phase 1

12.3 Notification Content
Title

Message

Timestamp

Action link (if applicable)

12.4 Failure/Retry Behavior
Best-effort

Log failures

12.5 Electron Notification Notes
In-app toasts via sonner

OS notifications via Electron Notification API

System tray via Electron Tray API

13. Security & Access Control
    13.1 Authentication
    No app-level authentication

OS user session only

MQTT broker credentials per profile

Credentials encrypted via Electron safeStorage

13.2 Authorization
Single-user: full access

Broker-side ACLs apply

13.3 Role-Based Access
Not applicable (single-user)

13.4 Data Access Rules
Local file access via main process

SQLite access via main process only

Export file access via main process only

13.5 API Security
IPC only — no HTTP server

Context isolation enabled

Node integration disabled in renderer

Preload script exposes whitelisted API only

No remote module

13.6 Audit Logging
Log connection events

Log subscription changes

Log export events

Log errors

13.7 Sensitive Data Handling
Passwords encrypted via safeStorage

TLS keys stored securely

Payloads may contain sensitive data

Export files may contain sensitive data

No secrets in renderer memory or localStorage

13.8 Session/Security Requirements
No session timeout (desktop)

No auto-lock

13.9 Electron Security Notes
CSP enforced via session.defaultSession.webRequest.onHeadersReceived

Navigation blocked to external URLs

window.open denied

webSecurity enabled

allowRunningInsecureContent disabled

Auto-updater signed (when implemented)

14. Non-Functional Requirements
    14.1 Performance
    Metric Target
    Client throughput ≥5,000 msg/sec
    UI update latency <100 ms
    Search latency <200 ms
    Startup time <3 sec
    First Contentful Paint <2.0 sec
    Idle memory <250 MB
    Idle CPU <2%
    Installer size <150 MB
    Tree render ≥30 FPS at 10,000 topics
    Message viewer ≥60 FPS at 10,000 messages
    14.2 Scalability
    Multiple connections

Multiple subscriptions

Large topic trees

Large message volumes

14.3 Availability
Offline-first

No cloud dependency

14.4 Reliability
Crash recovery

Data persistence

Auto-reconnect

14.5 Security
Per Section 13

14.6 Maintainability
Modular architecture

TypeScript throughout

Logging via pino

Documentation

14.7 Accessibility
Keyboard navigation

Screen reader support

High contrast

14.8 Logging
Application logs (pino)

Connection logs

Export logs

Error logs

Log rotation

14.9 Monitoring
Live statistics overlay

Connection health dashboard

Export status

14.10 Disaster Recovery
Config backup/restore

Data export/import

Crash recovery

SQLite WAL journal

15. Edge Cases & Exception Handling

# Category Edge Case Handling

1 Invalid inputs Invalid broker URL Validation error
2 Invalid inputs Invalid port Validation error
3 Invalid inputs Invalid JSON payload Validation error
4 Invalid inputs Invalid regex Validation error
5 Missing data No connections Empty state
6 Missing data No messages Empty state
7 Duplicate data Duplicate profile name Validation error
8 Duplicate data Duplicate client ID Broker disconnect
9 Concurrent actions Concurrent publish/subscribe Handled
10 API failures Broker unreachable Retry / error
11 Database failures SQLite locked Retry / error
12 Integration failures safeStorage unavailable Fallback / error
13 Timeout scenarios Connection timeout Error
14 Partial failures Some exports fail Log / continue
15 Unexpected user actions Rapid connect/disconnect Debounce
16 Unexpected user actions Delete while exporting Confirmation
17 Resource exhaustion Disk full Stop export / notify
18 Resource exhaustion Memory full Evict history
19 Network issues Network drop Auto-reconnect
20 Payload issues Binary payload HEX/Base64
21 Payload issues Huge payload Truncate + view
22 Topic issues Deep topic tree Virtualize
23 Topic issues Unicode topics Support UTF-8
24 Export issues File locked Error
25 Export issues Rotation race Queue writes
26 Electron issues Renderer crash Reload renderer
27 Electron issues Main crash Restart app
28 Electron issues IPC channel missing Error 16. Acceptance Criteria
16.1 Connection
Given valid broker settings, When user connects, Then status shows Connected within 5 sec.

Given saved profile, When app restarts, Then profile restored.

Given network drop, When auto-reconnect enabled, Then reconnects.

16.2 Subscribe
Given connected client, When user subscribes, Then messages appear in real time.

Given reconnect, When reconnected, Then subscriptions restored.

16.3 Topic Tree
Given incoming messages, When received, Then tree updates in real time.

Given topic node, When clicked, Then publish panel auto-fills.

16.4 Message Viewer
Given incoming message, When received, Then appears within 100 ms.

Given JSON payload, When viewed, Then pretty-printed.

16.5 Search
Given search input, When typed, Then results within 200 ms.

Given regex, When invalid, Then error shown.

16.6 Export
Given export enabled, When message arrives, Then appended within flush interval.

Given disk full, When write fails, Then export stops and user notified.

16.7 Publish
Given valid publish, When sent, Then message appears in viewer.

16.8 Unique Features
Given two messages, When diff opened, Then differences highlighted.

Given bookmarked topic, When filter applied, Then only favorites shown.

Given workspace saved, When loaded, Then session restored.

17. E2E Test Scenarios
    17.1 Positive Scenarios

# Scenario Steps Expected

1 Connect to broker Configure, connect Connected
2 Subscribe topic Subscribe Messages received
3 Publish message Publish Message in viewer
4 Search topic Search Results shown
5 Export NDJSON Export File written
6 Bookmark topic Bookmark Bookmark saved
7 Save workspace Save Workspace saved
8 Apply preset Preset Subscriptions applied
9 Replay message Replay Payload loaded
10 Diff messages Diff Differences shown
17.2 Negative Scenarios

# Scenario Steps Expected

1 Invalid URL Connect Error
2 Invalid port Connect Error
3 Invalid JSON Publish Error
4 Invalid regex Search Error
5 Duplicate profile Create Error
6 Disk full Export Stop + notify
17.3 Boundary Conditions

# Scenario Steps Expected

1 History size 1 2 messages Oldest removed
2 History size 10,000 10,001 messages Oldest removed
3 10,000 topics Render tree ≥30 FPS
4 10,000 messages Render viewer ≥60 FPS
5 100 MB export Rotate New file
6 Deep topic tree Render Responsive
17.4 Permission Scenarios

# Scenario Steps Expected

1 Single-user All actions Allowed
2 Broker ACL Denied topic Rejected
17.5 Business-Rule Scenarios

# Scenario Steps Expected

1 History bounded Overflow Oldest removed
2 Export appends Message NDJSON line appended
3 Subscriptions restored Reconnect Restored
17.6 Unique Feature Scenarios

# Scenario Steps Expected

1 Heatmap Live messages Color-coded
2 Schema detection JSON messages Schema inferred
3 Correlation view Related topics Paired
4 Command palette Ctrl+K Opened
5 Message pin Pin Persists
17.7 Integration Scenarios

# Scenario Steps Expected

1 External MQTT 3.1.1 Connect Connected
2 External MQTT 5.0 Connect Connected
3 TLS broker Connect Connected
4 WSS broker Connect Connected
17.8 Regression Scenarios

# Scenario Steps Expected

1 Full workflow All steps Success
2 Restart Restart app State recovered
3 Crash recovery Kill app State recovered
4 Renderer reload Ctrl+R UI restored 18. Reporting & Analytics
18.1 Reports
Message throughput report

Topic activity report

Export history report

18.2 Dashboards
Connection health dashboard

Live statistics overlay

18.3 KPIs
Messages/sec

Bytes/sec

Topic count

Reconnect count

Export lines/sec

18.4 Metrics
Connections

Messages received

Messages published

Topics discovered

Exports written

18.5 Filters
Time range

Connection

Topic

QoS

18.6 Export Requirements
NDJSON (primary)

JSON

CSV

18.7 Business Insights
Bottleneck detection

Activity trends

19. Dependencies
    19.1 Internal Dependencies
    Renderer ↔ Preload (contextBridge)

Preload ↔ Main (ipcRenderer / ipcMain)

Main ↔ MQTT.js

Main ↔ better-sqlite3

Main ↔ File writer

Main ↔ safeStorage

19.2 External Dependencies
Electron

Next.js

React

MQTT.js

better-sqlite3

electron-builder

electron-store

pino

diff

json-schema-inferrer

cmdk

sonner

19.3 APIs
MQTT 3.1.1

MQTT 5.0

19.4 Services
Electron safeStorage

Electron Notification

Electron Tray

Node.js fs

Node.js net / tls

19.5 Third-Party Systems
External MQTT brokers

19.6 Infrastructure Dependencies
Local disk

Local network

OS

20. Risks & Open Questions
    20.1 Known Risks

# Risk Impact Mitigation

1 Electron memory footprint Medium Optimize renderer, lazy-load
2 5,000 msg/sec client High Optimize MQTT.js batching
3 SQLite performance Medium WAL mode, batch writes
4 Cross-platform consistency Medium Test matrix
5 Real-time export backpressure Medium Bounded queue + rotation
6 IPC throughput limits Medium Batch messages at 60 Hz
7 Renderer crash loses UI state Medium Persist critical state in main
20.2 Potential Risks

# Risk Impact

1 Scope creep into Phase 2 High
2 Performance targets unrealistic High
3 Electron version breaking changes Medium
20.3 Missing Requirements
None. All Phase 1 requirements defined.

20.4 Ambiguous Requirements
None. All resolved.

20.5 Business Decisions Required
None.

20.6 Client Decisions Required
None.

21. Release & Implementation Plan
    21.1 MVP (Phase 1 — Release 1.0)

# Feature

1 MQTT connection (3.1.1 + 5.0, TCP/TLS/WS/WSS)
2 Subscribe / unsubscribe
3 Live topic tree
4 Real-time message viewer
5 Message history (bounded)
6 Topic & payload search
7 Live NDJSON export
8 Publish panel with auto-fill
9 Multi-format payload viewer
10 Settings
11 All unique features (Section 5.11)
12 Cross-platform builds (Windows, macOS, Linux)
21.2 Production Readiness
Performance testing

Cross-platform testing

Security review (Electron checklist)

Documentation

Installer packaging via electron-builder

Code signing (Windows, macOS)

21.3 Deployment
Installer for Windows (NSIS), macOS (DMG), Linux (AppImage, deb)

Auto-update via electron-updater

Release notes

21.4 Rollback Considerations
Config backup

Data export

Version rollback

Previous installer retention

Requirement Traceability
Requirement Feature Business Rule User Flow IPC/Data Acceptance Criteria E2E Test
FR-CON-001 Connection BR-V-001 8.1 mqtt:connect 16.1 17.1.1
FR-CON-002 Connection BR-V-001 8.1 mqtt:connect 16.1 17.1.1
FR-SUB-001 Subscribe BR-S-003 8.2 mqtt:subscribe 16.2 17.1.2
FR-TT-001 Topic Tree — 8.3 mqtt:treeUpdate 16.3 17.1.2
FR-MV-001 Message Viewer — 8.3 mqtt:message 16.4 17.1.3
FR-MH-001 History BR-DT-001 8.3 mqtt:getHistory 16.4 17.3.1
FR-SRCH-001 Search BR-V-008 8.4 search:query 16.5 17.1.4
FR-EXP-001 Export BR-DT-003 8.5 export:start 16.6 17.1.5
FR-PUB-001 Publish — 8.6 mqtt:publish 16.7 17.1.3
FR-PV-001 Payload Viewer — 8.3 mqtt:getHistory 16.4 17.1.3
FR-SET-001 Settings — — settings:save 16.1 17.1.1
FR-TT-011 Bookmark — 8.3 bookmark:add 16.8 17.1.6
FR-TT-012 Workspace — — workspace:save 16.8 17.1.7
Final Review — Requirement Gap Analysis
Missing
None. All Phase 1 requirements defined.

Ambiguous
None. All resolved.

Contradictory
None.

Dependent on Another Requirement
Export depends on message stream

Search depends on history

Diff depends on history

Replay depends on history

Requiring Client Confirmation
None. All confirmed.

Requiring Business Decision
None. All decided.

End of Phase 1 PRD — Electron + Next.js + Node.js Stack

This document is the final, approved specification for UniMQ Phase 1 — MQTT Explorer & Real-Time Message Workbench. It is ready for UI, frontend, backend, QA, and DevOps implementation without ambiguity.
