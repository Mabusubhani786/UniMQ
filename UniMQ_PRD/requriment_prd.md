UniMQ – Final Requirements Specification
Version: 1.0
Date: 2026-08-26
Status: Final

1. Document Purpose
   This document defines the complete business, functional, and end‑to‑end (E2E) requirements for UniMQ, a lightweight desktop application that combines a full‑featured MQTT client, embedded MQTT broker, message queue system, and job queue system with a unified visual management interface.

The specification includes all previously requested features: bounded message storage (last 30–50 messages), live JSON export with real‑time appending, topic‑based search, and dynamic topic population for publishing. It is intended for developers, testers, and product owners to ensure a shared understanding of expected behavior and quality attributes.

No specific technology stack is prescribed; implementation details are left to the development team, provided all functional and non‑functional requirements are met.

2. Business Requirements
   2.1 Problem Statement
   Developers and IoT engineers often need separate tools for debugging MQTT connections, running a local broker, implementing message queues, and managing job queues. Using multiple tools is heavy, complex to manage, and lacks unified visibility. There is a need for a single, lightweight, cross‑platform desktop application that provides all these capabilities in one place with minimal resource usage.

2.2 Business Goals
Reduce tool fragmentation – one application for MQTT client, broker, message queue, and job queue.

Lightweight footprint – small binary size and low memory usage compared to typical desktop applications.

Offline first – all data stored locally; no mandatory cloud dependency.

High performance – handle at least 10,000 MQTT messages per second in broker mode on a standard laptop.

Ease of use – intuitive GUI for beginners and advanced users.

Extensibility – modular architecture allowing future plugins and optional high‑performance backend storage.

2.3 Target Users
IoT developers testing and debugging MQTT devices.

Backend engineers simulating message queues and job processing locally.

System administrators monitoring and managing local brokers and queues.

Hobbyists and educators learning messaging concepts.

2.4 Success Criteria
User can connect to an external MQTT broker and publish/subscribe with QoS 0/1/2.

User can run an embedded MQTT broker on the local machine.

User can create message queues and route MQTT messages to them.

User can schedule delayed jobs with retries and priorities.

User can store and review the last N messages per topic.

User can export live MQTT traffic to a JSON file and stop at will.

User can search stored messages by topic pattern.

User can quickly publish to a topic by simply clicking on it anywhere in the UI.

All features are accessible through the GUI, without editing configuration files manually.

The application starts quickly and remains responsive under load.

3. Functional Requirements
   3.1 MQTT Client
   FR‑1.1 Connection Management
   The system shall allow the user to create, edit, delete, and save multiple MQTT connection profiles.

Each connection profile shall include:

Name (required, unique)

Protocol: MQTT over TCP, MQTT over TLS/SSL, WebSocket, Secure WebSocket, or other standard transports.

Host (required)

Port (auto‑filled based on protocol, but editable)

Client ID (auto‑generated if empty)

MQTT version: 3.1.1 or 5.0

Keep Alive interval (seconds, default 60)

The system shall support both MQTT 3.1.1 and 5.0 protocol features as defined by the OASIS specification.

The user shall be able to test the connection before saving (optional).

FR‑1.2 Authentication & Security
The system shall support username/password authentication.

The system shall support TLS/SSL connections with:

CA certificate (file upload or paste)

Client certificate and private key (mutual TLS)

Option to verify server certificate

ALPN protocols for MQTT 5 (optional)

Passwords and private keys shall be stored securely (encrypted) in the local database.

FR‑1.3 Last Will and Testament (LWT)
The user can configure a will message with:

Topic, payload, QoS, retain flag

Will delay (MQTT 5 only)

Content type (MQTT 5 only)

The will message shall be published by the broker if the client disconnects abnormally.

FR‑1.4 Publish / Subscribe
The system shall allow publishing messages to a topic with:

QoS 0, 1, or 2

Retain flag

Payload formatted as plain text, JSON, Hex, or Base64

The system shall support subscribing to topics with:

QoS 0, 1, or 2

MQTT wildcard topics (+, #)

The system shall support MQTT 5 shared subscriptions ($share/group/topic).

The UI shall display incoming messages in real time with topic, QoS, retain flag, and timestamp.

FR‑1.5 Dynamic Topic Populate in Publish Panel (New)
The system shall provide a "Publish" panel where the user can enter a topic and payload to publish a message.

Whenever the user selects a topic from any of the following UI elements:

Topic tree

Message history list (by clicking a message or topic)

Search results

Subscriptions list

Any other component that displays a topic name

The system shall automatically populate the topic field in the Publish panel with the selected topic.

The user may still edit the topic manually after auto‑population.

This behavior shall be configurable (enabled by default) in the application settings.

The selected topic shall be highlighted or indicated in the source component to show it is currently set in the publish panel.

FR‑1.6 Message History Storage
The system shall store the last N messages per subscribed topic (or per subscription filter) in memory, where N is user‑configurable (default 50, range 10–500).

The stored messages shall include:

Timestamp (system time of receipt)

Topic

Payload (raw)

QoS

Retain flag

MQTT 5 user properties (if any)

The history shall be maintained per topic, not globally, to avoid mixing unrelated messages.

The user shall be able to clear history for a specific topic or all topics.

If persistence is enabled (optional), history shall also be saved to the local database and loaded on restart.

FR‑1.7 Live JSON Export
The system shall allow the user to start a live export of incoming MQTT messages to a JSON file.

The export shall support selecting one or more topic filters (wildcards allowed).

The export format shall be JSON Lines (NDJSON) – each line contains a self‑contained JSON object representing one message.

Each exported line shall include at least:

timestamp (Unix epoch seconds or milliseconds)

topic

qos

retain

payload (Base64 encoded to preserve binary content)

Optional MQTT 5 properties

The export shall append messages in real time as they arrive, without rewriting the file.

The user shall be able to stop the export at any time; the file shall be properly flushed and closed.

If the target file already exists, the system shall offer options: overwrite or append.

The UI shall show export status (active, number of messages written, file path).

FR‑1.8 Search Messages
The system shall provide a search interface to find stored messages based on:

Topic pattern (exact or wildcard using MQTT matching rules)

Payload content (substring match on decoded text or hex)

QoS (optional)

Time range (from/to)

Search shall be performed against the in‑memory message history (and optionally persisted history if enabled).

Results shall be displayed in a list with the same details as normal message view.

The search shall be responsive for up to 10,000 stored messages.

3.2 Embedded MQTT Broker
FR‑2.1 Broker Configuration
The user can start/stop an embedded MQTT broker from the UI.

The broker shall support multiple listeners (TCP, TLS, WebSocket, WebSocket Secure) on user‑defined ports.

The broker shall support MQTT 3.1.1 and 5.0.

The broker shall implement QoS 0/1/2, retained messages, will messages, and persistent sessions.

The broker shall provide basic authentication (username/password) and ACL (topic permissions) defined via the UI.

The broker shall expose $SYS topics for monitoring (connections, messages sent/received, etc.).

The broker shall support bridging/forwarding to other MQTT brokers.

The broker shall have configurable resource limits (max connections, max message size, max topic depth).

FR‑2.2 Broker Integration with UI
The UI shall display real‑time broker statistics: connected clients, messages per second, uptime.

The UI shall allow viewing active client sessions and their subscriptions.

The UI shall allow inspecting retained messages and deleting them.

3.3 Message Queue System
FR‑3.1 Exchanges and Queues
The system shall allow creating exchanges of types:

Direct (exact routing key match)

Topic (wildcard routing)

Fanout (broadcast)

Headers (route based on header attributes)

The system shall allow creating durable or transient queues.

Queues shall store messages when no consumer is connected.

Messages can be acknowledged automatically or manually.

Messages can have a Time‑To‑Live (TTL); expired messages are either dropped or moved to a Dead Letter Queue (DLQ).

The system shall support Dead Letter Exchanges (DLX) for failed messages.

The UI shall show queue depth, consumer count, and message rates.

FR‑3.2 Bindings and Routing Rules
The user can bind queues to exchanges with routing keys/patterns via a visual editor.

The system shall allow creating routing rules from MQTT topics to queues:

Incoming MQTT messages matching a topic filter are routed to a specific queue.

Optional payload conditions (e.g., JSON field equals a value).

The system shall allow routing from queues to MQTT topics:

Messages consumed from a queue are published to a configured MQTT topic.

The system shall support simple message transformations (e.g., JSON field extraction) in routing rules.

3.4 Job Queue System
FR‑4.1 Job Types and Scheduling
The system shall support:

Delayed jobs (execute after a specified delay or at a specific time)

Priority jobs (low, normal, high, critical)

Retry jobs with exponential backoff (configurable attempts and delay)

Parent‑child job dependencies (flows)

The system shall support bulk job submission (enqueue multiple jobs at once).

FR‑4.2 Job Processing
The system shall provide built‑in workers that execute jobs either:

Internally (predefined job types, e.g., HTTP request, publish MQTT message)

Externally by executing a system command or script (user‑defined)

The system shall track job progress (0–100%) and display it in the UI.

The system shall support job timeouts (kill job after N seconds).

The system shall support rate limiting (max jobs per minute per queue).

The system shall emit events for job lifecycle (queued, active, completed, failed, stalled) and allow triggering webhooks or scripts.

FR‑4.3 Job Persistence
Jobs and their states shall be persisted locally so they survive application restart.

3.5 Routing & Rule Engine
FR‑5.1 Rule Definition
The user can create rules that define:

Source: MQTT topic pattern, queue, or job event

Condition: optional payload filter (e.g., JSON path, header match)

Action: route to MQTT topic, enqueue to message queue, create job, or execute script

Rules shall be evaluated in real time with low latency (<10 ms overhead).

FR‑5.2 Rule UI
The UI shall provide a visual rule editor (form‑based) with ability to test rules against sample messages.

3.6 General UI Requirements
FR‑6.1 Dashboard
Show overview of:

Active MQTT client connections (status)

Broker statistics (if running)

Queue depths

Active jobs

System resource usage (CPU, memory)

FR‑6.2 Connection Manager
List all saved MQTT connections with status.

Connect/disconnect buttons, edit/delete actions.

Show connection details (broker, port, protocol, version).

FR‑6.3 Topic Tree
Visual tree of subscribed topics.

Live update when new topics appear.

Clicking a topic shall update the Publish panel topic field (per FR‑1.5).

FR‑6.4 Message Viewer
Show list of messages for selected topic with pagination or infinite scroll.

Payload formatting (JSON, text, hex, Base64) toggle.

Message details side panel (QoS, retain, timestamp, user properties).

Clicking a message or topic in the viewer shall update the Publish panel topic field.

FR‑6.5 Queue Dashboard
Table of queues with metrics.

Ability to purge queue, delete queue, inspect individual messages.

FR‑6.6 Job Dashboard
Table of jobs with status, progress, retries, and timeline.

Ability to retry, cancel, or delete jobs.

Visual representation of job flows (DAG).

FR‑6.7 Settings
Global preferences (theme, default QoS, history size, export options, dynamic topic populate enable/disable).

Export/import all configurations (connections, rules, queues, jobs) as JSON/YAML.

3.7 Persistence and Storage
All application configuration (connections, rules, queue definitions, job definitions) shall be stored locally.

Message history can optionally be persisted (toggle in settings).

Job states and queue messages shall be persisted by default (durable).

An optional high‑performance backend storage mode may be selectable for high‑throughput scenarios.

4. Non‑Functional Requirements
   4.1 Performance
   MQTT client: handle at least 5,000 messages per second incoming.

Embedded broker: handle at least 10,000 messages per second (QoS 0) on a 4‑core CPU.

Message queue: enqueue/dequeue 2,000 messages per second with persistence.

Job queue: schedule and process 100 jobs per second.

UI latency: message display delay < 100 ms from receipt.

Search: complete search across 10,000 messages in < 500 ms.

4.2 Resource Usage
Binary size: small (< 15 MB for installer).

Memory: < 100 MB idle, < 200 MB under heavy load.

CPU: minimal when idle (<1%).

4.3 Cross‑Platform
Support Windows 10+, macOS 11+, and Linux (common distributions).

Consistent behavior and UI across platforms.

4.4 Security
All sensitive data (passwords, private keys) encrypted at rest.

TLS 1.2+ supported.

No external network calls except for MQTT/broker connections made by user.

4.5 Usability
Intuitive, responsive UI with dark/light theme.

Keyboard shortcuts for common actions (connect, publish, subscribe).

Tooltips and documentation within the app.

No need to manually edit config files; everything via GUI.

4.6 Reliability
Crash‑safe: local storage transactions ensure data integrity.

Graceful handling of network errors with clear user feedback.

No data loss for persisted queues/jobs on normal shutdown.

4.7 Maintainability & Extensibility
Modular architecture with clear boundaries.

Plugin system for broker extensions and job processors (future).

Well‑documented code and APIs for contributors.

5. End‑to‑End (E2E) Requirements and Workflows
   5.1 User Stories and Acceptance Criteria
   E2E‑1: Connect to an External MQTT Broker and Publish/Subscribe
   Given the user has a running MQTT broker.

When the user creates a new connection profile, fills in host/port, selects MQTT 5.0, and clicks Connect.

Then the connection status shows "Connected" and the UI displays the broker information.

When the user subscribes to topic test/+/temp with QoS 1.

And publishes a message to test/room1/temp with QoS 1 and payload {"temp":23.5}.

Then the message appears in the message viewer for that topic with QoS 1 and correct payload.

E2E‑2: Use Embedded Broker
Given the user starts the embedded broker on port 1884.

When another MQTT client publishes to hello/world.

Then the UniMQ UI shows the broker receiving the message (if subscribed to that topic or in broker statistics).

And any local MQTT client connection to this broker can subscribe and receive the message.

E2E‑3: Route MQTT Message to a Queue
Given the user has an MQTT connection and a message queue named alerts.

When the user creates a routing rule: source MQTT topic sensors/+, condition payload.temp > 30, action enqueue to alerts.

And publishes an MQTT message to sensors/room1 with payload {"temp":32}.

Then the queue alerts depth increases by 1, and the message appears in the queue inspector.

E2E‑4: Schedule a Delayed Job
Given the user opens the job queue dashboard.

When they create a job of type "Publish MQTT" with payload, delay of 10 seconds, and priority high.

Then the job appears in the scheduled list.

After 10 seconds, the job moves to active, then completed, and the corresponding MQTT message is published to the configured topic.

E2E‑5: Store Last 50 Messages and Review
Given the user has subscribed to topic device/+/data.

When 60 messages are published rapidly to that topic.

Then the message history for that topic shows only the last 50 messages (oldest 10 discarded).

And the user can scroll through them and see details.

E2E‑6: Live Export to JSON File
Given the user has an active MQTT subscription.

When they click "Start Export", select topics, and choose a file path export.jsonl.

Then the export status indicator shows "Exporting… 0 messages".

When messages arrive, each message is appended as a new line in export.jsonl in real time.

And the export counter increments.

When the user clicks "Stop Export", the file is closed and no further messages are written.

Then the user can open the file and see one JSON object per line.

E2E‑7: Search Stored Messages
Given the user has stored messages from topics home/livingroom/temp, home/kitchen/temp, and office/temp.

When they search with topic pattern home/+/temp and payload substring "23".

Then only messages from home/livingroom/temp and home/kitchen/temp that contain "23" in the payload are shown.

E2E‑8: Persistence of Configuration and History
Given the user has created connections, routing rules, queues, and jobs.

When they close and reopen the application.

Then all configurations are restored.

And if message history persistence was enabled, the last 50 messages per topic are still available.

E2E‑9: Publish to a Selected Topic via Topic Tree (New)
Given the user has an active MQTT connection and is subscribed to topic pattern home/+/temperature.

When the user clicks on a specific topic (e.g., home/livingroom/temperature) in the topic tree.

Then the Publish panel's topic field automatically changes to home/livingroom/temperature.

When the user types a payload (e.g., "23.5") and clicks Publish.

Then the message is published to that exact topic, and the user can see it in the message history (if subscribed) or in the broker's message flow.

6. Data Model (Conceptual)
   (Technology‑agnostic, just for reference)

Connection: id, name, protocol, host, port, client_id, mqtt_version, keep_alive, clean_session, tls_config, will_config, auth, default_qos, default_retain.

StoredMessage: id, topic, payload (binary), qos, retain, timestamp, properties.

MessageQueue: id, name, durable, ttl, max_length, dead_letter_queue_id.

Exchange: id, name, type (direct/topic/fanout/headers).

Binding: id, exchange_id, queue_id, routing_key, headers.

Job: id, type, data, priority, status, retries, max_retries, delay_until, progress, parent_id, queue_name.

RoutingRule: id, source_type, source_pattern, condition, action_type, action_params.

ExportSession: id, file_path, topic_filters, started_at, message_count.

All persisted locally with the option for a high‑performance backend.

7. Acceptance Criteria for Release
   All functional requirements (FR‑1.1 to FR‑6.7) are implemented and pass manual/automated tests.

E2E workflows 5.1.1 through 5.1.9 pass on at least Windows and Linux.

Performance benchmarks meet Section 4.1.

Binary size and memory usage meet Section 4.2.

UI is responsive and visually consistent.

The dynamic topic populate behavior works as described in all applicable UI components.
