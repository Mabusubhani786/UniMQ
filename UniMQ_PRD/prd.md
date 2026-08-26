UniMQ – Product Requirements Document (PRD)
Version: 1.0
Date: 2026-08-26
Status: Final

1. Product Overview
   UniMQ is a lightweight, cross‑platform desktop application that integrates a full‑featured MQTT client, an embedded MQTT broker, a message queue system, and a job queue system into a unified visual management interface. It is designed for developers, IoT engineers, and system administrators who need a single tool for local messaging, debugging, and automation tasks without heavy resource usage or cloud dependencies.
2. Business Problem
   Developers and IoT engineers currently rely on multiple, disconnected tools for:

Debugging MQTT connections and traffic.

Running a local MQTT broker.

Implementing message queues and job processing.

This fragmentation leads to:

High cognitive load and tool switching overhead.

Inconsistent visibility across different components.

Increased system resource usage from running multiple applications.

Complexity in setting up and managing local messaging infrastructure.

There is a clear need for a unified, lightweight, offline‑first desktop application that provides all these capabilities in one place.

3. Product Vision
   To become the go‑to local messaging and automation workbench for developers and IoT professionals by delivering an intuitive, high‑performance, and extensible desktop application that seamlessly combines MQTT client, broker, message queue, and job queue functionalities with real‑time visual management.
4. Goals & Objectives
   Business Goals:

Reduce tool fragmentation by providing a single application for MQTT client, broker, message queue, and job queue.

Maintain a lightweight footprint (small binary, low memory, low CPU).

Operate entirely offline with local data storage.

Achieve high performance (e.g., 10,000 MQTT messages/sec in broker mode).

Ensure ease of use for both beginners and advanced users.

Support future extensibility via a modular architecture and plugins.

Product Objectives (short‑term):

Deliver all core features described in Section 3 of the provided specification (MQTT client, embedded broker, message queue, job queue, routing, UI).

Meet all functional and non‑functional requirements outlined in the specification.

Pass the nine end‑to‑end workflows defined in Section 5.

5. Target Users & Stakeholders
   Primary Users:

IoT developers testing and debugging MQTT devices.

Backend engineers simulating message queues and job processing locally.

System administrators monitoring and managing local brokers and queues.

Hobbyists and educators learning messaging concepts.

Stakeholders:

Product Owner / Client Representative.

Development Team.

QA/Testing Team.

End‑users (community feedback).

6. User Needs & Pain Points
   User Need Pain Point Addressed
   Debug MQTT connections quickly Existing tools are separate and lack unified view
   Run a local MQTT broker without extra setup Need to install/configure separate broker software
   Simulate message queues and job processing locally No integrated solution; often requires coding
   Store and review recent MQTT messages Most clients do not retain history or search
   Export live MQTT traffic for analysis Manual copy‑paste or complex scripts
   Publish to a topic by simply clicking on it Time‑consuming manual entry
   Monitor broker/queue/job metrics in real time Lack of consolidated dashboard
   Work offline with no cloud dependency Many tools require cloud accounts or internet
7. Product Scope
   In Scope:

MQTT client supporting MQTT 3.1.1 and 5.0, multiple transports, authentication, LWT, publish/subscribe, history storage, live JSON export, topic search, dynamic topic population.

Embedded MQTT broker with multi‑listener support, QoS 0/1/2, retained messages, persistent sessions, authentication, ACL, $SYS topics, bridging.

Message queue system with exchanges (direct, topic, fanout, headers), durable/transient queues, TTL, DLQ, visual routing editor.

Job queue system with delayed/priority jobs, retries with backoff, dependencies, progress tracking, timeouts, rate limiting.

Rule engine for routing between MQTT topics, queues, and jobs.

Unified desktop GUI with dashboard, connection manager, topic tree, message viewer, queue/job dashboards, settings.

Local persistence for configurations, optionally for message history, and always for queue/job states.

Cross‑platform support (Windows 10+, macOS 11+, Linux).

Out of Scope:

Cloud‑based multi‑user collaboration or remote management.

Mobile or web versions.

Built‑in support for protocols other than MQTT (e.g., AMQP, CoAP).

Advanced enterprise features (clustering, federation) in initial release.

8. Product Modules
   MQTT Client Module – connection management, publish/subscribe, history, export, search.

Embedded Broker Module – broker lifecycle, listeners, authentication, ACL, monitoring.

Message Queue Module – exchanges, queues, bindings, routing rules, DLQ.

Job Queue Module – job scheduling, processing, persistence, dependencies.

Routing & Rule Engine Module – source‑condition‑action rules between components.

UI/UX Module – dashboard, connection manager, topic tree, message viewer, queue/job dashboards, settings.

Persistence & Storage Module – local database for configurations, optional history, durable queues/jobs.

Export Module – live JSON export functionality.

9. Features
   MQTT Client:

Multiple connection profiles (create, edit, delete, save).

Support for MQTT over TCP, TLS, WebSocket, Secure WebSocket.

MQTT 3.1.1 and 5.0 protocol features.

Username/password and TLS (including mutual TLS).

Last Will and Testament configuration.

Publish with QoS 0/1/2, retain, payload formatting (text, JSON, Hex, Base64).

Subscribe with wildcards and shared subscriptions.

Real‑time message display with metadata.

Dynamic topic population in publish panel from any topic display.

Bounded message history (last N messages per topic, configurable default 50).

Live JSON export to NDJSON file with real‑time appending.

Topic‑based and payload‑based search across stored messages.

Embedded Broker:

Start/stop broker from UI.

Multiple listeners (TCP, TLS, WebSocket, Secure WebSocket).

QoS 0/1/2, retained messages, persistent sessions.

Basic authentication and ACL via UI.

$SYS topic monitoring.

Bridging to other MQTT brokers.

Resource limits (max connections, message size, topic depth).

Real‑time broker statistics and client session inspection.

Message Queue:

Exchanges: direct, topic, fanout, headers.

Durable and transient queues.

Manual/auto acknowledgement.

TTL and Dead Letter Queue support.

Visual editor for bindings and routing rules.

Queue dashboard with depth, consumer count, rates.

Job Queue:

Delayed, priority, and retry jobs.

Parent‑child dependencies (flows).

Built‑in job types (HTTP request, publish MQTT) and external command/script execution.

Progress tracking, timeouts, rate limiting.

Persistence of job states across restart.

Job dashboard with status, progress, retries, DAG view.

Routing & Rule Engine:

Rule definition with source, condition, action.

Real‑time evaluation (<10 ms overhead).

Visual rule editor with testing capability.

General UI:

Dashboard overview (connections, broker stats, queue depths, jobs, resource usage).

Connection manager with status and actions.

Topic tree with live updates and click‑to‑populate publish.

Message viewer with pagination, formatting toggle, details panel.

Queue dashboard.

Job dashboard.

Settings (theme, defaults, export options, dynamic topic populate enable/disable).

Import/export configurations as JSON/YAML.

10. Feature Requirements
    Detailed feature requirements are extracted from the provided specification’s Functional Requirements (FR) section and are organized below per module.

10.1 MQTT Client
Connection Management

System shall allow creation, editing, deletion, and saving of multiple MQTT connection profiles.

Each profile includes: name (unique), protocol (TCP, TLS, WebSocket, Secure WebSocket), host, port, client ID (auto‑generated if empty), MQTT version (3.1.1 or 5.0), keep‑alive interval (default 60s).

Support MQTT 3.1.1 and 5.0 as per OASIS specification.

Optional connection test before saving.

Authentication & Security

Support username/password authentication.

Support TLS/SSL with CA certificate, client certificate/private key (mutual TLS), verify server certificate option, ALPN for MQTT 5.

Store passwords and private keys encrypted at rest.

Last Will & Testament

Configurable will message: topic, payload, QoS, retain, will delay (MQTT 5), content type (MQTT 5).

Publish / Subscribe

Publish with QoS 0/1/2, retain flag, payload formatted as plain text, JSON, Hex, or Base64.

Subscribe with QoS 0/1/2, wildcard topics (+, #), shared subscriptions ($share/group/topic) for MQTT 5.

Real‑time display of incoming messages with topic, QoS, retain, timestamp.

Dynamic Topic Populate

When a topic is selected from topic tree, message history, search results, subscriptions list, or any topic‑displaying component, the publish panel topic field auto‑populates with that topic.

User may still edit manually.

Behavior configurable (enabled by default).

Source component highlights the selected topic.

Message History Storage

Store last N messages per subscribed topic or subscription filter (N configurable, default 50, range 10–500).

Each stored message includes timestamp, topic, raw payload, QoS, retain, MQTT 5 user properties.

History maintained per topic, not globally.

Clear history for specific topic or all.

Optional persistence to local database; if enabled, reload on restart.

Live JSON Export

Start/stop live export of incoming MQTT messages to a JSON file.

Select one or more topic filters (wildcards allowed).

Format: JSON Lines (NDJSON) – each line is a self‑contained JSON object.

Each line includes at least: timestamp, topic, qos, retain, payload (Base64 encoded), optional MQTT 5 properties.

Real‑time appending without rewriting file.

Stop export flushes and closes file properly.

If target file exists, offer overwrite or append.

UI shows export status, message count, file path.

Search Messages

Search interface based on: topic pattern (exact or MQTT wildcard), payload substring, QoS, time range.

Searches in‑memory history (and persisted if enabled).

Results displayed with same details as message viewer.

Responsive for up to 10,000 stored messages.

10.2 Embedded MQTT Broker
Start/stop broker from UI.

Support multiple listeners (TCP, TLS, WebSocket, Secure WebSocket) on user‑defined ports.

Support MQTT 3.1.1 and 5.0.

Implement QoS 0/1/2, retained messages, will messages, persistent sessions.

Basic authentication (username/password) and ACL (topic permissions) configured via UI.

Expose $SYS topics for monitoring.

Support bridging to other MQTT brokers.

Configurable resource limits (max connections, max message size, max topic depth).

Real‑time broker statistics (connections, messages/sec, uptime).

View active client sessions and their subscriptions.

Inspect and delete retained messages.

10.3 Message Queue System
Exchanges of types: direct, topic, fanout, headers.

Durable or transient queues.

Queues store messages when no consumer connected.

Manual or automatic acknowledgement.

Message TTL; expired messages dropped or moved to DLQ.

Dead Letter Exchanges supported.

Visual editor for bindings and routing rules.

Queue dashboard shows depth, consumer count, message rates.

Purge queue, delete queue, inspect individual messages.

10.4 Job Queue System
Delayed jobs (delay or specific time), priority jobs (low/normal/high/critical), retry with exponential backoff (configurable attempts/delay), parent‑child dependencies.

Bulk job submission.

Built‑in workers execute internally (HTTP request, MQTT publish) or externally (system command/script).

Track job progress (0–100%).

Job timeouts (kill after N seconds).

Rate limiting (max jobs per minute per queue).

Lifecycle events (queued, active, completed, failed, stalled) trigger webhooks or scripts.

Jobs and states persisted locally.

10.5 Routing & Rule Engine
Rules define source (MQTT topic pattern, queue, job event), condition (payload filter, header match), action (route to MQTT topic, enqueue to queue, create job, execute script).

Rules evaluated real‑time with <10 ms overhead.

Visual rule editor with test capability.

10.6 UI Requirements
Dashboard showing active MQTT connections, broker statistics, queue depths, active jobs, system resource usage.

Connection manager listing profiles with status, connect/disconnect, edit/delete.

Topic tree visual, live update, click populates publish topic.

Message viewer with pagination/infinite scroll, payload formatting toggle, details panel.

Queue dashboard (table of queues, metrics, actions).

Job dashboard (table of jobs, status, progress, retries, DAG view).

Settings for global preferences (theme, default QoS, history size, export options, dynamic topic populate).

Export/import configurations as JSON/YAML.

11. Functional Requirements
    The following functional requirements (FR) are taken verbatim (or slightly condensed) from the specification and are the authoritative source for implementation. Each FR is identified with its original numbering.

FR‑1.1 Connection Management
As described in Feature Requirements 10.1.

FR‑1.2 Authentication & Security
As described.

FR‑1.3 Last Will and Testament
As described.

FR‑1.4 Publish / Subscribe
As described.

FR‑1.5 Dynamic Topic Populate
As described.

FR‑1.6 Message History Storage
As described.

FR‑1.7 Live JSON Export
As described.

FR‑1.8 Search Messages
As described.

FR‑2.1 Broker Configuration
As described.

FR‑2.2 Broker Integration with UI
As described.

FR‑3.1 Exchanges and Queues
As described.

FR‑3.2 Bindings and Routing Rules
As described.

FR‑4.1 Job Types and Scheduling
As described.

FR‑4.2 Job Processing
As described.

FR‑4.3 Job Persistence
As described.

FR‑5.1 Rule Definition
As described.

FR‑5.2 Rule UI
As described.

FR‑6.1 Dashboard
As described.

FR‑6.2 Connection Manager
As described.

FR‑6.3 Topic Tree
As described.

FR‑6.4 Message Viewer
As described.

FR‑6.5 Queue Dashboard
As described.

FR‑6.6 Job Dashboard
As described.

FR‑6.7 Settings
As described.

FR‑7 Persistence and Storage
All configurations stored locally. Optional message history persistence (toggle). Job states and queue messages persisted by default. Optional high‑performance backend storage mode.

12. Non‑Functional Requirements
    Performance

MQTT client: handle ≥5,000 messages/sec incoming.

Embedded broker: handle ≥10,000 messages/sec (QoS 0) on 4‑core CPU.

Message queue: enqueue/dequeue ≥2,000 messages/sec with persistence.

Job queue: schedule and process ≥100 jobs/sec.

UI latency: message display delay <100 ms from receipt.

Search: complete across 10,000 messages <500 ms.

Resource Usage

Binary size <15 MB (installer).

Memory <100 MB idle, <200 MB heavy load.

CPU <1% idle.

Cross‑Platform

Support Windows 10+, macOS 11+, common Linux distributions.

Consistent behavior and UI.

Security

Sensitive data (passwords, private keys) encrypted at rest.

TLS 1.2+.

No external network calls except user‑initiated MQTT/broker connections.

Usability

Intuitive responsive UI, dark/light theme.

Keyboard shortcuts for common actions.

Tooltips and built‑in documentation.

No need to edit config files manually.

Reliability

Crash‑safe local storage transactions.

Graceful network error handling with clear feedback.

No data loss for persisted queues/jobs on normal shutdown.

Maintainability & Extensibility

Modular architecture with clear boundaries.

Plugin system for broker extensions and job processors (future).

Well‑documented code and APIs.

13. User Stories
    The specification provides nine end‑to‑end user stories with acceptance criteria. They are summarized here; full details in Section 5 of the original specification.

E2E‑1: Connect to external MQTT broker and publish/subscribe.

E2E‑2: Use embedded broker.

E2E‑3: Route MQTT message to a queue based on payload condition.

E2E‑4: Schedule a delayed job that publishes an MQTT message.

E2E‑5: Store last 50 messages per topic and review.

E2E‑6: Live export to JSON file and stop.

E2E‑7: Search stored messages by topic pattern and payload.

E2E‑8: Persistence of configuration and history across restart.

E2E‑9: Publish to a selected topic via topic tree (dynamic populate).

14. Acceptance Criteria
    Acceptance criteria are defined for each E2E story (see original Section 5) and for overall release:

All functional requirements (FR‑1.1 to FR‑6.7) implemented and pass manual/automated tests.

E2E workflows 1–9 pass on Windows and Linux.

Performance benchmarks meet Section 4.1 (NFR).

Binary size and memory usage meet Section 4.2 (NFR).

UI responsive and visually consistent.

Dynamic topic populate behavior works in all applicable UI components.

15. User Flows & Workflows
    Typical user workflows:

MQTT Debugging Flow
Create connection profile → Connect → Subscribe to topic filter → View live messages → Publish to topic (auto‑populated) → Review history → Export traffic.

Local Broker Setup Flow
Start embedded broker → Configure listeners/ports → Add authentication/ACL → Other clients connect → Monitor broker stats via dashboard.

Message Routing Flow
Create queue → Define routing rule (source MQTT, condition) → Publish MQTT message → Verify message enqueued → Consume from queue → Optionally route to MQTT topic.

Job Scheduling Flow
Open job dashboard → Create delayed job (type, payload, delay, priority) → Observe job lifecycle → On completion, verify side effect (e.g., MQTT message published).

Data Export Flow
Active subscription → Start JSON export → Select topics → Messages stream to file → Stop export → Open NDJSON file.

Search Flow
Accumulate message history → Open search → Enter topic pattern/payload → View filtered results.

16. Business Rules
    Message History: Only the most recent N messages per topic are retained (N configurable, default 50). Older messages are discarded.

Routing Conditions: A routing rule only triggers if the source message matches the pattern and the optional payload condition evaluates true.

Job Retry: Retries follow exponential backoff with configurable maximum attempts and delay; after max retries, job marked failed.

Queue TTL: Messages with TTL expire and are either dropped or moved to DLQ based on configuration.

DLQ: Dead Letter Exchanges can be bound to queues to handle failed messages.

Export File: If target file exists, user chooses overwrite or append; export appends JSON lines in real time.

Dynamic Topic Populate: Enabled by default; can be disabled in settings.

Broker Authentication: Only configured username/password pairs can connect; ACL controls topic access.

Job Dependencies: Parent‑child dependencies require parent job to complete before child starts.

Rate Limiting: Job queue can restrict max jobs per minute per queue.

17. Roles & Permissions
    UniMQ is a single‑user desktop application; therefore, there are no application‑level user roles. However, the embedded MQTT broker can enforce:

Authentication: Username/password combinations.

ACL: Permissions per user/topic (publish, subscribe, both).

The main user has full control over all application features and broker configuration.

18. Data Requirements
    Conceptual Data Model (technology‑agnostic):

Connection: id, name, protocol, host, port, client_id, mqtt_version, keep_alive, clean_session, tls_config, will_config, auth, default_qos, default_retain.

StoredMessage: id, topic, payload (binary), qos, retain, timestamp, properties.

MessageQueue: id, name, durable, ttl, max_length, dead_letter_queue_id.

Exchange: id, name, type (direct/topic/fanout/headers).

Binding: id, exchange_id, queue_id, routing_key, headers.

Job: id, type, data, priority, status, retries, max_retries, delay_until, progress, parent_id, queue_name.

RoutingRule: id, source_type, source_pattern, condition, action_type, action_params.

ExportSession: id, file_path, topic_filters, started_at, message_count.

All persisted locally, with an option for high‑performance backend storage.

19. Integration Requirements
    External MQTT brokers: Connect to any standard MQTT 3.1.1 or 5.0 broker over TCP, TLS, WebSocket, or Secure WebSocket.

Scripts/Commands: Execute system commands or scripts as job processors.

Webhooks: Trigger HTTP callbacks on job lifecycle events (queued, active, completed, failed, stalled).

File System: Read/write JSON export files, import/export configuration files.

No other third‑party integrations required.

20. UI/UX Requirements
    Dashboard: Overview of active connections, broker statistics, queue depths, active jobs, CPU/memory usage.

Connection Manager: List of profiles with status indicators, connect/disconnect buttons, edit/delete actions.

Topic Tree: Hierarchical view of subscribed topics, live updates, click‑to‑populate publish panel.

Message Viewer: List of messages for selected topic, payload formatting toggle (JSON, text, hex, Base64), side details panel.

Queue Dashboard: Table of queues with metrics (depth, consumers, rates), actions to purge/delete, message inspector.

Job Dashboard: Table of jobs with status, progress, retries; actions to retry/cancel/delete; visual DAG for job flows.

Settings: Global preferences (theme, default QoS, history size, export options, dynamic topic populate enable/disable), export/import config.

Responsiveness: UI must remain responsive under load; message display delay <100 ms.

Themes: Dark and light theme support.

Keyboard Shortcuts: For common actions (connect, publish, subscribe, start/stop broker, etc.).

Tooltips and built‑in help: Provide contextual guidance.

21. Security & Privacy Requirements
    All sensitive data (passwords, private keys) encrypted at rest in local database.

Support TLS 1.2+ for secure MQTT connections and broker listeners.

Option to verify server certificates; support mutual TLS.

No external network calls except those explicitly initiated by the user (MQTT connections, webhooks, script execution).

Embedded broker authentication and ACL protect local broker from unauthorized access.

Application itself runs locally; no data leaves the machine unless configured to (e.g., publishing to external broker).

22. Notifications & Error Handling
    Connection errors: Clear, non‑blocking notifications when MQTT connection fails or drops; option to reconnect automatically.

Export errors: If file cannot be written, show error and stop export safely.

Job failures: Display failure reason, retry count; allow manual retry.

Routing errors: If a rule action fails, log error and optionally route to DLQ.

Broker errors: Show warnings for port conflicts, TLS misconfigurations.

UI feedback: All user actions (connect, publish, subscribe, start/stop broker, etc.) provide immediate visual feedback (spinner, success/failure toast).

System notifications: Option to show desktop notifications for important events (e.g., broker started, job completed) – not in spec, but as future enhancement? We avoid inventing; keep as open question.

23. Reports & Analytics
    Dashboard metrics: Active connections count, broker uptime, messages/sec, queue depths, active jobs, CPU/memory usage.

Broker statistics: Connected clients, messages sent/received, retained messages count (via $SYS topics).

Queue metrics: Depth, consumer count, message rates (in/out).

Job metrics: Jobs per status, average processing time, failure rate.

Export session stats: Number of messages written, file path.

Search results: Count of matches.

24. Dependencies & Constraints
    Technology‑agnostic: No specific tech stack prescribed; development team may choose appropriate languages/frameworks as long as NFRs are met.

Cross‑platform: Must run on Windows 10+, macOS 11+, and Linux; therefore chosen technology must support those platforms.

Performance targets: Must meet all NFRs; may require efficient I/O and data structures.

Binary size constraint: <15 MB installer; avoid heavy dependencies.

Local storage: Must use a local database (e.g., SQLite or similar) that supports transactions and encryption.

MQTT protocol: Must fully implement MQTT 3.1.1 and 5.0 as per OASIS standards.

25. Assumptions
    Users have basic knowledge of MQTT and messaging concepts.

The application runs on standard desktop hardware (4‑core CPU, 8 GB RAM) for performance benchmarks.

No multi‑user collaboration or cloud synchronization is required in initial version.

The embedded broker will not be used for production‑scale broker deployments; it is intended for local testing/small‑scale use.

Security threats are limited to local machine and network; no need for advanced sandboxing.

JSON export is used for debugging/analysis, not as a high‑performance logging system.

The user may run the application with administrative privileges if needed (e.g., for binding privileged ports).

26. Risks
    Performance under high load: Incoming message rate may exceed UI rendering capabilities; mitigation: efficient batching, virtual scrolling.

Data loss: If the application crashes during write operations; mitigation: transactional writes, flush on shutdown.

Security vulnerabilities: Stored passwords/keys could be compromised if local encryption is weak; mitigation: use strong encryption algorithms and key storage.

Cross‑platform UI inconsistencies: Different OS behaviors may affect usability; mitigation: test on all platforms, use cross‑platform UI toolkit.

Protocol compliance: MQTT 5.0 features are complex; risk of incomplete implementation; mitigation: thorough testing against standard brokers.

Scope creep: Attempting to add too many advanced features; mitigation: strict adherence to MVP scope and priorities.

Resource usage: Memory may balloon with large message history or many queues/jobs; mitigation: enforce limits, use efficient data structures.

27. MVP Scope & Priorities
    MVP (Must Have):

MQTT client with connection profiles, publish/subscribe, history (last 50), search, live JSON export.

Embedded broker with basic functionality (start/stop, QoS 0/1/2, retained, auth).

Message queue system (direct/fanout exchanges, durable queues, TTL, DLQ).

Job queue system (delayed/priority jobs, retries, basic persistence).

Basic rule engine (MQTT→queue, queue→MQTT).

Unified UI with dashboard, connection manager, topic tree, message viewer, queue/job dashboards, settings.

Local persistence of configurations and durable queues/jobs.

Post‑MVP (Should Have):

Advanced routing rules (payload conditions, transformations).

Job dependencies and DAG view.

Broker bridging and advanced ACL.

High‑performance backend storage option.

Plugin system.

Nice to Have (Later):

Webhooks for job events.

Import/export configurations.

Additional job types (HTTP request, script execution) – actually these are in spec as part of job queue; we should include as MVP? The spec lists them as built‑in workers. We'll include them in MVP because required by FR.

More advanced UI features like keyboard shortcuts, tooltips.

Given the specification is very comprehensive, MVP essentially includes all FRs. But we can prioritize: the core modules must all be present; advanced features like bridging, rule testing, job dependencies can be considered must‑have if in spec. For brevity, we state that MVP includes all FR sections because the specification calls them final requirements.

Priorities: P0 (critical) = MQTT client, embedded broker, message queue, job queue, UI. P1 = routing engine, export, search, persistence. P2 = bridging, advanced ACL, plugin hooks.

28. Success Metrics / KPIs
    Functional completeness: 100% of FRs implemented and pass acceptance tests.

E2E test pass rate: 9/9 workflows pass on Windows and Linux.

Performance benchmarks: Meet or exceed all NFR performance targets (e.g., broker throughput ≥10,000 msg/s).

Resource usage: Binary <15 MB, memory <100 MB idle, CPU <1% idle.

Usability: Time to connect to a broker <30 seconds for a new user (qualitative).

Stability: No data loss in 100 consecutive normal shutdowns (automated test).

Search performance: <500 ms for 10,000 messages.

29. Future Enhancements
    Plugin system for broker extensions and custom job processors.

High‑performance backend storage (e.g., using a database or dedicated engine) for large message volumes.

Cloud synchronization and remote management (optional).

Advanced visualization of message flows and routing rules.

Additional protocol support (AMQP, CoAP) as plugins.

Built‑in MQTT traffic simulator for load testing.

Export to other formats (CSV, Parquet).

Enhanced rule engine with scripting (JavaScript/Python).

Multi‑window or tabbed interface for concurrent views.
