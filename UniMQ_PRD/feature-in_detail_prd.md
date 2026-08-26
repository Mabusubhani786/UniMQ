UniMQ – Detailed Feature Elaboration for All Functional Requirements
This document provides an implementation‑ready elaboration of every functional requirement (FR) defined in the UniMQ – Final Requirements Specification. It is intended to complement the PRD by adding granular behavioral, data, UI, and business rule details. Each feature group is broken down into consistent subsections to ensure clarity for development and testing.

Where the original specification already provides sufficient detail, this elaboration focuses on operational specifics, defaults, and edge cases without introducing new product requirements.

1. MQTT Client – FR‑1.1 Connection Management
   1.1 Feature Overview
   Manages multiple MQTT connection profiles. Users can create, edit, delete, and save profiles for connecting to external brokers. Profiles store connection parameters, security settings, and protocol options.

1.2 Functional Scope
Create new connection profile.

Edit existing profile.

Delete profile.

Save profile (persist locally).

Test connection before saving (optional).

List all saved profiles with status.

Connect/disconnect using a profile.

1.3 Detailed Behavior
Profile Fields (UI Form)

Field Required Default Validation / Notes
Name Yes Empty Unique among all profiles. Non‑empty string, max 100 chars.
Protocol Yes mqtt:// Options: mqtt://, mqtts://, ws://, wss:// (or dropdown).
Host Yes Empty Valid hostname or IP address.
Port Yes (auto‑filled) Based on protocol: 1883 for mqtt, 8883 for mqtts, 80 for ws, 443 for wss Editable integer 1–65535.
Client ID No Auto‑generated UUID if empty String max 65535 bytes (MQTT spec limit).
MQTT Version Yes 3.1.1 Dropdown: 3.1.1 or 5.0.
Keep Alive (seconds) Yes 60 Integer 1–65535.
Clean Session Yes true Boolean.
Default QoS (profile-level) Yes 0 Used as default for publish panel when this profile is active.
Default Retain Yes false Boolean.
Username No Empty Only if authentication enabled.
Password No Empty Stored encrypted (see Security).
TLS Config Conditional – See FR‑1.2.
LWT Config Conditional – See FR‑1.3.
ALPN Protocols No Empty Only for MQTT 5 + TLS. Comma‑separated list, e.g., mqtt.
Test Connection (Optional)

Button “Test” in profile editor.

Attempts to establish connection with current field values without saving.

Displays success/failure and error reason.

Does not store any data.

Connection States

Disconnected, Connecting, Connected, Error, Reconnecting (if auto‑reconnect enabled – but spec does not require auto‑reconnect; keep as future enhancement, so state Error only).

UI shows state with color indicator.

Persistence

All profiles stored in local SQLite Connection table.

Sensitive fields (password, private key) encrypted (AES‑256‑GCM) using key from OS secure storage.

1.4 Data Requirements
Connection entity as per conceptual model, with additional columns for:

tls_config (JSON blob)

will_config (JSON blob)

auth (username, encrypted password)

default_qos, default_retain

1.5 UI/UX Specifics
Connection Manager screen lists profiles in a table: Name, Host:Port, Protocol, Version, Status (icon + text).

Actions per row: Connect/Disconnect, Edit, Delete (with confirmation).

“New Connection” button opens profile editor modal/dialog.

Profile editor uses tabbed sections: General, Security, Last Will, Advanced.

1.6 Business Rules
Profile name must be unique; attempting to save duplicate shows error.

When protocol changes, port auto‑fills but user may override.

Client ID auto‑generation uses a UUID or random string; user can modify.

Clean Session = false implies persistent session with broker (MQTT 3.1.1/5.0). The app must handle session resumption correctly.

Deleting a profile does not affect active connection; if connected, it first disconnects.

1.7 Acceptance Criteria
User can create a profile with all required fields and save it.

Profile appears in list.

User can edit and save changes.

User can delete profile; it disappears from list after confirmation.

Test connection with valid broker shows success; invalid shows error.

Connecting with saved profile establishes connection and updates status.

1.8 Open Questions
Should auto‑reconnect be supported? (Not in spec; may be added later.)

Should profile import/export via settings include passwords? (Handled in Settings elaboration – exclusion default.)

2. MQTT Client – FR‑1.2 Authentication & Security
   2.1 Feature Overview
   Supports authentication mechanisms (username/password) and secure connections via TLS/SSL, including mutual TLS. Stores sensitive credentials securely.

2.2 Functional Scope
Username/password authentication for MQTT connections.

TLS configuration: CA certificate, client certificate, private key, server certificate verification, ALPN protocols.

Encryption of stored passwords and private keys.

2.3 Detailed Behavior
Username/Password

In profile editor Security tab, fields “Username” and “Password”.

If username is empty, password is ignored.

Password input masked; show/hide toggle available.

Passwords are encrypted before storing in database.

TLS Configuration

Enabled when protocol is mqtts:// or wss:// (or user explicitly enables TLS).

Fields:

Use TLS checkbox.

CA Certificate: file upload (PEM) or paste into text area. Optional if “Verify server certificate” is unchecked.

Client Certificate: file upload (PEM). Required for mutual TLS.

Private Key: file upload (PEM, possibly encrypted). Required for mutual TLS.

Verify Server Certificate: checkbox, default true. If unchecked, connection allows self‑signed or untrusted server certificates (insecure).

ALPN Protocols: comma‑separated list, only for MQTT 5.0 and TLS. Example: mqtt.

Private key is stored encrypted; certificate files are stored as text (public) or encrypted if they contain private key? Typically client cert is public, private key is secret; we encrypt the private key only.

Certificate Validation

When connecting, if Verify Server Certificate is true, the CA certificate (or system trust store) is used to validate server certificate chain and hostname.

If false, connection proceeds even with invalid certificate (warning shown in UI).

Mutual TLS

If client certificate and private key are provided, the client presents them during TLS handshake.

If private key is encrypted, user must enter passphrase when first using the connection (or store it encrypted with master key; spec says private keys stored securely, so we can store passphrase in OS keychain or prompt each time).

2.4 Data Requirements
Connection table includes auth (JSON: username, password_encrypted), tls_config (JSON: ca_cert, client_cert, private_key_encrypted, verify_server, alpn_protocols).

Encryption uses AES‑256‑GCM with key stored in OS secure storage.

2.5 UI/UX Specifics
Security tab with clear grouping.

File upload buttons with drag‑and‑drop support.

Show filename after upload.

Option to paste certificate text.

“Test Connection” validates TLS settings and shows detailed errors (e.g., “Certificate expired”, “Hostname mismatch”).

2.6 Business Rules
If TLS is enabled but CA certificate is empty and Verify Server Certificate is true, connection fails with error.

If mutual TLS is requested but client certificate or key missing, connection fails.

Passwords and private keys are never displayed in plaintext after entry.

Export of connection profile excludes password and private key by default (see Settings).

2.7 Acceptance Criteria
User can connect to a TLS broker with valid CA cert.

User can connect to a broker requiring username/password.

User can connect to a broker requiring mutual TLS with client cert and key.

Invalid CA or certificate causes connection failure with clear error.

Stored passwords and private keys are encrypted; plaintext not found in database file.

2.8 Open Questions
Should there be an option to use system trust store instead of custom CA? (Probably yes, but spec doesn't specify; can default to system if no CA provided.)

Should we support encrypted private keys with passphrase entry each time? (Likely yes for security.)

3. MQTT Client – FR‑1.3 Last Will and Testament (LWT)
   3.1 Feature Overview
   Allows configuration of a will message that is published by the broker if the client disconnects unexpectedly.

3.2 Functional Scope
Configure will topic, payload, QoS, retain.

MQTT 5 specific: will delay, content type.

Will is stored per connection profile.

3.3 Detailed Behavior
UI Fields (in Connection Profile – Last Will tab)

Enable Last Will checkbox.

Topic (string, required if enabled)

Payload (text area, can be plain text/JSON/hex/base64 based on a format selector)

QoS (0,1,2)

Retain (boolean)

Will Delay (seconds, integer, only visible for MQTT 5)

Content Type (string, only MQTT 5, e.g., application/json)

Behavior

When connection is established, if LWT enabled, the client sends will message in CONNECT packet.

If client disconnects abnormally (network drop, not clean disconnect), broker publishes will message.

If user disconnects cleanly from UI, will message is not published (unless session expires? Standard MQTT behavior).

Will configuration is stored with profile.

3.4 Data Requirements
Connection table has will_config JSON: {enabled, topic, payload, qos, retain, will_delay, content_type}.

3.5 UI/UX Specifics
Tab in profile editor.

Payload format selector similar to publish panel (plain text, JSON, hex, base64).

3.6 Business Rules
Will can only be enabled if topic is non‑empty.

Will delay and content type only applicable to MQTT 5; if MQTT version is 3.1.1, these fields are hidden/disabled.

Retain defaults to false.

QoS defaults to 0.

3.7 Acceptance Criteria
User configures LWT and connects; broker receives will settings.

Abrupt network disconnection causes broker to publish will message (verified with external broker).

Clean disconnect does not publish will.

3.8 Open Questions
Should we support will payload as binary? (Spec says payload formatted as plain text/JSON/hex/base64 – same as publish.)

4. MQTT Client – FR‑1.4 Publish / Subscribe
   4.1 Feature Overview
   Enables publishing messages to topics and subscribing to topics, including MQTT wildcards and shared subscriptions. Displays incoming messages in real time.

4.2 Functional Scope
Publish panel with topic, payload, QoS, retain, payload format.

Subscribe panel: add subscription with topic filter and QoS; list active subscriptions.

Message viewer showing incoming messages with metadata.

Support for MQTT 5 shared subscriptions.

4.3 Detailed Behavior
Publish Panel

Fields:

Topic: text input, auto‑populated by dynamic topic populate (FR‑1.5) if enabled.

Payload: text area. Format selector: Plain Text, JSON, Hex, Base64.

QoS: dropdown 0,1,2 (default from connection profile or global setting).

Retain: checkbox (default from profile).

Publish button: disabled if no active connection or topic empty.

On click, message is published to current active connection.

If multiple connections active? Spec does not clarify; we assume one active connection at a time (or user selects). For MVP, only one active connection supported? The spec implies multiple profiles can be saved but not necessarily multiple simultaneous connections. We'll assume user can connect to multiple, but publish panel requires selecting which connection to publish on (a dropdown). This is a gap; we note as open question.

Subscribe

In a “Subscriptions” panel or as part of MQTT client view:

Input for topic filter (e.g., test/+/temp), QoS dropdown.

“Subscribe” button.

List of active subscriptions with topic, QoS, and unsubscribe action.

Supports MQTT wildcards + and #.

Shared subscription syntax $share/group/topic accepted only for MQTT 5.

Message Viewer

Displays messages arriving on subscribed topics.

Each message row shows: timestamp, topic, QoS, retain flag, payload (truncated), and a way to expand details.

Payload formatting toggle: Plain Text, JSON (pretty), Hex, Base64.

Clicking a message populates publish panel topic (FR‑1.5).

Message details side panel: full payload, QoS, retain, timestamp, MQTT 5 user properties.

4.4 Data Requirements
Active subscriptions stored in memory; optionally persisted? Not specified, so in‑memory only.

Incoming messages stored in history (see FR‑1.6).

4.5 UI/UX Specifics
Publish panel and subscription list typically in the main MQTT client view.

Message viewer below or beside.

Color‑coded QoS maybe.

Payload displayed in monospace font.

4.6 Business Rules
Publishing requires an active connection; if none, publish button disabled.

Subscribing requires an active connection.

QoS 0/1/2 as per MQTT spec.

Retain flag is only set on publish; retained messages from broker are displayed with retain indicator.

Shared subscriptions are treated as normal subscriptions but group name is part of filter.

Topic filters cannot be empty; invalid characters rejected.

4.7 Acceptance Criteria
User can publish message with QoS 1, retain false to a topic.

Subscriber receives message with correct topic and payload.

User can subscribe with wildcard and receive matching messages.

Shared subscription works with MQTT 5 broker.

Message viewer updates in real time (<100ms).

4.8 Open Questions
Can user have multiple simultaneous MQTT connections? If so, publish/subscribe needs connection selection. Spec not explicit; likely one active connection per profile, but user could have multiple profiles connected at once? This needs decision.

Should subscriptions be persisted across sessions? Spec doesn't require; perhaps not in MVP.

5. MQTT Client – FR‑1.5 Dynamic Topic Populate in Publish Panel
   5.1 Feature Overview
   Automatically fills the topic field in the Publish panel when the user clicks on a topic displayed anywhere in the UI.

5.2 Functional Scope
Works in Topic Tree, Message Viewer (clicking message or topic), Search Results, Subscriptions List, and any other topic‑displaying component.

Configurable enable/disable in Settings (default enabled).

Highlights the selected topic in source component.

5.3 Detailed Behavior
When user clicks on a topic label (or a message entry whose topic is distinct), the Publish panel’s topic field is set to that exact topic.

If the source is a subscription filter (e.g., home/+/temp), clicking on it populates the topic with the filter string, not the concrete topic. But spec says “selects a topic from any UI element” – for subscription list, it might populate with the actual subscribed filter. For topic tree, it populates with concrete topic. For message history, it uses the message’s topic.

Manual edit after auto‑populate is allowed.

The source component shows a visual indicator (e.g., highlighted background or icon) that the topic is currently set in Publish panel.

Setting can be turned off globally; when off, clicking topics does nothing to publish panel.

5.4 Data Requirements
No persistent data beyond the setting in Settings table (dynamic_topic_populate boolean).

5.5 UI/UX Specifics
Visual highlight style consistent across components (e.g., blue outline or background).

Tooltip on hover: “Click to set publish topic”.

5.6 Business Rules
Behavior only active when a connection is active? No, it should work regardless of connection state; the topic is populated, but publish button remains disabled until connection active.

If multiple topics are selected in a multi‑select context, only the last clicked one is used.

Highlight is cleared when user manually changes topic in publish panel.

5.7 Acceptance Criteria
Clicking topic in Topic Tree populates publish topic.

Clicking message in Message Viewer populates publish topic.

Clicking search result populates publish topic.

Disabling feature in settings stops auto‑population.

User can manually edit after auto‑population.

5.8 Open Questions
Should we support multi‑select and populate with a pattern? No, spec says exact topic.

6. MQTT Client – FR‑1.6 Message History Storage
   6.1 Feature Overview
   Stores the last N messages per topic (or per subscription filter) in memory, with optional persistence.

6.2 Functional Scope
Configurable N (default 50, range 10–500).

History per topic or per subscription filter.

Stored message includes timestamp, topic, payload, QoS, retain, MQTT 5 user properties.

Clear history per topic or all.

Optional persistence to local DB and reload on restart.

6.3 Detailed Behavior
Storage Design

In‑memory data structure: Map<topic, Deque<StoredMessage></storedmessage>> with fixed maximum size N.

The “topic” key is the actual topic string of received message, not the subscription filter. For wildcard subscriptions, each concrete topic gets its own queue.

N is global; applied to all topics.

When a new message arrives for a topic, add to end; if size > N, remove oldest.

Message fields:

timestamp: Unix epoch milliseconds (or seconds? Spec says system time of receipt; use milliseconds for precision).

topic: string.

payload: raw bytes (stored as Blob or base64 in memory).

qos: integer.

retain: boolean.

user_properties: JSON object (MQTT 5 only), null if none.

Persistence

If “persist message history” setting is enabled, each message is also written to StoredMessage table in SQLite.

On restart, messages are loaded into memory per topic with same N limit (older messages beyond N are discarded).

If persistence is disabled, only in‑memory; lost on close.

Clear History

UI option per topic (e.g., right‑click topic in Topic Tree → Clear History) and global “Clear All History” button.

Clears in‑memory and persisted if applicable.

6.4 Data Requirements
StoredMessage table as per data model, with index on topic and timestamp for search.

In‑memory structure optimized for fast insertion/eviction.

6.5 UI/UX Specifics
Message Viewer displays history for selected topic.

History size indicator (e.g., “50/50 messages”).

Settings for history size and persistence toggle.

6.6 Business Rules
N must be between 10 and 500; setting outside range rejected.

Changing N immediately truncates existing histories.

If persistence is enabled, the database is trimmed to N per topic on startup and when N changes.

Clearing all history also clears persisted data.

6.7 Acceptance Criteria
With N=50, receiving 60 messages for a topic results in only last 50 retained.

History per topic is independent.

Enabling persistence and restarting restores history.

Clear per topic removes only that topic’s messages.

6.8 Open Questions
Should history also be stored per subscription filter rather than per topic? Spec says per topic or per subscription filter; we choose per concrete topic for clarity.

Should payload be stored as raw bytes or string? Raw for binary support.

7. MQTT Client – FR‑1.7 Live JSON Export
   7.1 Feature Overview
   Allows real‑time export of incoming MQTT messages to a JSON Lines file.

7.2 Functional Scope
Start/stop export.

Select one or more topic filters (wildcards allowed).

NDJSON format with specified fields.

Real‑time appending.

File conflict handling (overwrite/append).

UI shows status, count, file path.

7.3 Detailed Behavior
Export Session

User clicks “Start Export” in toolbar or context menu.

Dialog prompts:

Topic filters (multi‑select or comma‑separated input; supports wildcards).

File path (save dialog).

If file exists: radio buttons “Overwrite” or “Append”. Default from Settings.

On start, a new ExportSession record is created (in memory or persisted? Not critical; can be in memory).

For each incoming MQTT message that matches any selected topic filter, a JSON line is appended to file:

timestamp: Unix epoch milliseconds (integer).

topic: string.

qos: 0/1/2.

retain: true/false.

payload: Base64 encoded string of raw payload.

properties: optional object containing MQTT 5 user properties.

Appending uses file handle with write/flush on each message (or buffer with periodic flush to ensure real‑time; spec says real‑time appending, so flush after each write).

UI shows status: “Exporting… N messages” and file path.

User clicks “Stop Export”: file is closed, status changes to “Export stopped”.

7.4 Data Requirements
ExportSession conceptual entity, but only needed in memory; no persistent requirement.

File I/O handling.

7.5 UI/UX Specifics
Export status indicator in status bar or dedicated panel.

Start/Stop buttons.

If export is active and user tries to exit app, prompt to stop export first.

7.6 Business Rules
If target file exists and user chooses Overwrite, file is truncated before writing.

If Append, new lines are added to end.

Export only includes messages received after export starts (not historical).

If no topic filter selected, export all messages? Spec says select one or more; maybe require at least one. We assume user must specify at least one filter.

Export does not alter message history.

7.7 Acceptance Criteria
Start export with filter sensors/+; messages matching are written in real time.

File is NDJSON with correct fields.

Stop export closes file; no further writes.

Overwrite truncates existing file; append adds to end.

UI counter increments correctly.

7.8 Open Questions
Should export include messages from broker’s own $SYS topics? Only if filter matches.

Should we support JSON pretty print? No, NDJSON is single line per message.

8. MQTT Client – FR‑1.8 Search Messages
   8.1 Feature Overview
   Search stored messages by topic pattern, payload content, QoS, and time range.

8.2 Functional Scope
Search interface.

Criteria: topic pattern (MQTT wildcard), payload substring, QoS, time range.

Searches in‑memory history (and persisted if enabled).

Display results with same details as message viewer.

Responsive up to 10,000 messages.

8.3 Detailed Behavior
Search UI

Search bar or dedicated dialog.

Fields:

Topic pattern (text input; supports + and #).

Payload substring (text input, case‑sensitive? default case‑sensitive; toggle optional).

QoS dropdown (Any, 0, 1, 2).

Time range: from timestamp and to timestamp (date/time pickers).

“Search” button.

Search Logic

Iterate over all stored messages (in memory, possibly across all topics).

For topic pattern: use MQTT matching rules (exact or wildcard). If field empty, match all.

For payload substring: decode payload as UTF‑8 text (if possible) or hex representation; check if substring exists (case‑sensitive). If payload is binary, hex search may be more appropriate; we allow both.

For QoS: if selected, match exact QoS.

For time range: filter by timestamp between from and to (inclusive).

Results sorted by timestamp descending (most recent first).

Performance

For 10,000 messages, scan should be <500 ms. In‑memory linear scan is acceptable; with SQLite if persisted, use indexed query.

Display

Results list similar to message viewer with topic, timestamp, QoS, retain, payload snippet.

Clicking a result populates publish panel (FR‑1.5).

Option to clear search and return to normal history view.

8.4 Data Requirements
No extra data; uses existing stored messages.

8.5 UI/UX Specifics
Search panel accessible from main toolbar or within message viewer.

Show count of matches.

8.6 Business Rules
If persistence enabled, search also queries persisted messages beyond in‑memory N? Spec says search against in‑memory history (and optionally persisted if enabled). So if persistence is on, search should include persisted messages, even if older than N? It says “against the in‑memory message history (and optionally persisted history if enabled).” This suggests persisted history may contain more than N? But history storage is also N per topic, persisted. So essentially same set. We'll treat as union of in‑memory and persisted (which should be identical if persistence is on).

Wildcard matching for topic uses MQTT rules: + matches one level, # matches multiple levels.

Empty topic pattern matches all topics.

8.7 Acceptance Criteria
Search with topic pattern home/+/temp returns messages from home/livingroom/temp and home/kitchen/temp.

Search with payload substring returns matching messages.

Search with QoS filter returns only messages with that QoS.

Search with time range returns messages within range.

Search completes within 500ms for 10k messages.

8.8 Open Questions
Should search be case‑insensitive for payload? Provide toggle.

Should we support regex? Not in spec, no.

9. Embedded MQTT Broker – FR‑2.1 Broker Configuration
   9.1 Feature Overview
   Allows starting and stopping an embedded MQTT broker with configurable listeners, authentication, and resource limits.

9.2 Functional Scope
Start/stop broker from UI.

Multiple listeners (TCP, TLS, WebSocket, WebSocket Secure) on user‑defined ports.

MQTT 3.1.1 and 5.0 support.

QoS 0/1/2, retained messages, will messages, persistent sessions.

Basic authentication and ACL via UI.

$SYS topic monitoring.

Bridging to other MQTT brokers.

Resource limits.

9.3 Detailed Behavior
Broker Control

Broker starts on demand via button.

Status indicator (running/stopped).

Ports and listeners configured in Broker Settings panel.

Listener configuration: for each listener, specify type (TCP/TLS/WS/WSS), port, optional TLS settings (same as client TLS but for server: certificate, private key, CA for mutual TLS).

Multiple listeners can be added/removed.

Authentication: enable username/password; define user accounts (username, password) via UI.

ACL: define rules per user or topic: allow/deny publish/subscribe on specific topic patterns.

Broker Features

Must implement MQTT 3.1.1/5.0 protocol.

Retained messages stored in memory (or DB? spec doesn't specify; memory is fine).

Persistent sessions: store session state per client ID in SQLite for durability across broker restarts.

Will messages processed.

$SYS topics: broker publishes stats like connections, messages received/sent, etc. at intervals.

Bridging

User can configure a bridge to another MQTT broker: specify remote broker address, credentials, topic mappings (in/out).

Bridge connects and forwards messages.

Resource Limits

Max connections (integer, default 100).

Max message size (bytes, default 1MB).

Max topic depth (levels, default 32).

Settings enforced; when exceeded, broker rejects.

9.4 Data Requirements
Broker configuration stored in SQLite (listeners JSON, users, ACL, limits, bridge config).

Retained messages: in‑memory or persisted; for MVP memory only (lost on stop).

Sessions: persisted if persistent session required; can store client session data in SQLite.

$SYS stats: computed on the fly.

9.5 UI/UX Specifics
Broker Settings panel with tabs: Listeners, Authentication/ACL, Bridging, Limits.

Start/Stop button in main toolbar or Broker panel.

Broker status in dashboard.

9.6 Business Rules
Only one embedded broker instance can run at a time.

If port conflict, broker fails to start with clear error.

TLS listener requires server certificate and private key.

ACL rules applied in order; default deny if no match.

Bridge is optional; if configured, connects when broker starts.

9.7 Acceptance Criteria
User starts broker on port 1884; external client can connect.

Broker supports QoS 0/1/2.

Retained messages work.

Authentication: correct username/password required; wrong credentials rejected.

ACL: restricted topic not accessible.

$SYS topics visible to subscribed clients.

Bridge forwards messages to remote broker.

Resource limits enforced.

9.8 Open Questions
Should retained messages be persisted across broker restart? Spec not explicit; often retained messages are stored in memory, but for persistence we could store in DB. We'll note as open.

Should broker support MQTT 5 features like user properties, topic aliases? Yes, as part of MQTT 5 support.

10. Embedded MQTT Broker – FR‑2.2 Broker Integration with UI
    10.1 Feature Overview
    Provides real‑time broker statistics and management within the UniMQ UI.

10.2 Functional Scope
Display broker stats: connected clients, messages per second, uptime.

View active client sessions and their subscriptions.

Inspect retained messages and delete them.

10.3 Detailed Behavior
Statistics Dashboard

On Dashboard or Broker tab, show:

Uptime (formatted).

Connected clients count.

Messages in/sec, out/sec (or total).

Possibly $SYS topics live.

Updates every second.

Client Sessions

Table of connected clients: Client ID, IP address, protocol, connected since, subscriptions count.

Ability to disconnect a client (force disconnect) – not specified but implied? Spec only says “view active client sessions and their subscriptions”. We'll only view, not disconnect, to avoid extra features.

Clicking a client shows its subscriptions (topic, QoS).

Retained Messages

List of retained messages: topic, payload (truncated), QoS.

Ability to delete a retained message (publish empty retained message to that topic).

UI updates.

10.4 Data Requirements
No extra persistent data; broker provides live data.

10.5 UI/UX Specifics
Separate “Broker” view or section within Dashboard.

10.6 Business Rules
Only active when broker is running.

Deleting retained message is done by publishing zero‑byte payload with retain flag to that topic.

10.7 Acceptance Criteria
Stats update correctly.

Active clients are listed.

Retained messages can be inspected and deleted.

10.8 Open Questions
Should we allow disconnecting clients? Not in spec, so no.

11. Message Queue System – FR‑3.1 Exchanges and Queues
    11.1 Feature Overview
    Provides message queue functionality with exchanges, queues, TTL, DLQ, and visual management.

11.2 Functional Scope
Create exchanges of types: direct, topic, fanout, headers.

Create durable or transient queues.

Store messages when no consumer.

Manual/auto acknowledgement.

TTL with drop or DLQ.

Dead Letter Exchanges.

UI shows queue depth, consumer count, rates.

11.3 Detailed Behavior
Exchange Creation

Form: name, type (direct/topic/fanout/headers), durable (boolean), auto‑delete (optional, but not in spec; we skip).

Stored in Exchange table.

Queue Creation

Form: name, durable (boolean), TTL (seconds, optional), max length (optional), dead letter exchange (optional).

If TTL set, messages expire after that duration; expired messages either dropped (if no DLX) or routed to DLX.

Durable queue: messages persisted to SQLite; transient queue: messages only in memory.

Bindings

User creates binding between exchange and queue with routing key (for direct/topic) or header matcher (for headers).

Via visual editor.

Message Flow

When a message is published to an exchange, it is routed to bound queues based on exchange type and routing key.

Queues store messages until consumed.

Consumer can ack manually or auto‑ack (depending on queue setting? We'll assume per queue: auto‑ack boolean).

Queue depth = number of messages waiting.

Consumer count = number of active consumers (for internal consumers? UniMQ can act as consumer? Spec says message queue system, likely we have built‑in consumer for routing to MQTT/jobs, but user can also inspect. We'll show consumer count based on internal consumers.)

Dead Letter

If DLX configured, messages that expire or are rejected (if manual ack and rejected) are published to DLX.

11.4 Data Requirements
Tables: MessageQueue, Exchange, Binding, Message (for queued messages).

Message payload stored as blob.

For durable queues, messages persisted.

11.5 UI/UX Specifics
Queue Dashboard: table of queues with metrics.

Exchange management view.

Visual binding editor: drag‑and‑drop or form‑based.

11.6 Business Rules
Queue names and exchange names unique.

Durable queue persists messages across restart; transient loses on shutdown.

TTL applies to each message from enqueue time.

If no consumer, messages accumulate until max length (if set) then drop or dead‑letter.

11.7 Acceptance Criteria
Create exchange types; publish message routed correctly.

Create durable queue; messages survive restart.

TTL expires message and sends to DLQ.

UI shows correct depth and rates.

11.8 Open Questions
How are messages consumed? Through routing rules to MQTT/jobs, or does user manually consume? The spec describes routing from queues to MQTT topics and jobs. So consumption is automatic via rules. We'll design internal consumers triggered by rules.

Need to support multiple consumers? Probably not for MVP.

12. Message Queue System – FR‑3.2 Bindings and Routing Rules
    12.1 Feature Overview
    Visual editor for bindings and routing rules between MQTT topics and queues.

12.2 Functional Scope
Bind queues to exchanges with routing keys.

Routing rules: MQTT topic → queue (with optional payload condition).

Routing rules: queue → MQTT topic (with optional transformation).

12.3 Detailed Behavior
Binding Editor

List of exchanges and queues.

User selects exchange, queue, and enters routing key (direct/topic) or header attributes (headers type).

For fanout, no routing key.

Bindings stored in Binding table.

MQTT → Queue Routing

Create rule: source MQTT topic pattern (wildcards), condition (optional JSON path expression or simple equality), destination queue.

When MQTT message arrives and matches pattern and condition, enqueue to queue.

Condition example: payload.temp > 30 (using JSON path). UI provides simple builder (field, operator, value).

Queue → MQTT Routing

Create rule: source queue, destination MQTT topic.

When a message is consumed from queue, publish to MQTT topic.

Optional transformation: extract JSON field from payload and use as topic or payload. Simple transformation UI (source field, destination). For MVP, support JSON field extraction only.

UI

Rules list with enable/disable.

Visual rule editor: form with source type, source pattern, condition builder, action type, action parameters.

“Test” button to simulate with sample message.

12.4 Data Requirements
RoutingRule table as per data model, with action_params storing queue name, MQTT topic, transform settings.

12.5 UI/UX Specifics
Routing Rules section in main nav.

List of rules with on/off toggles.

Editor with dropdowns and fields.

12.6 Business Rules
Rules evaluated in real time; latency <10ms.

If condition fails, no action.

Transformation errors (e.g., missing field) cause message to be dropped or sent to DLQ? Not specified; we can log error and drop.

12.7 Acceptance Criteria
Create binding and publish message; queue receives.

Create MQTT→queue rule with condition; only matching messages enqueued.

Create queue→MQTT rule; message consumed from queue is published to topic.

Transformation works.

12.8 Open Questions
Should we support multiple actions in a rule? Spec says single action; we keep one.

13. Job Queue System – FR‑4.1 Job Types and Scheduling
    13.1 Feature Overview
    Supports delayed jobs, priority jobs, retries with backoff, dependencies, and bulk submission.

13.2 Functional Scope
Job types: delayed (execute after delay or at specific time), priority (low/normal/high/critical), retry with exponential backoff, parent‑child dependencies.

Bulk job submission.

13.3 Detailed Behavior
Job Creation

Job has: type (built‑in: HTTP Request, Publish MQTT, or External Command/Script), data (parameters), priority, status, retries, max_retries, delay_until, progress, parent_id, queue_name.

Delayed job: set delay_until to now + delay or absolute timestamp.

Priority: affects ordering when multiple jobs ready.

Retry: on failure, job retried up to max_retries times with exponential backoff (base delay configurable, default 5s, multiplier 2).

Dependencies: if parent_id set, job not started until parent completes successfully.

Bulk Submission

UI allows entering multiple jobs (e.g., JSON array or CSV) and enqueueing them at once.

13.4 Data Requirements
Job table persisted.

13.5 UI/UX Specifics
Job Dashboard with filters by status, priority.

Form to create job.

Bulk import via file (JSON/YAML/CSV) or paste.

13.6 Business Rules
Max retries configurable per job; default 3.

Backoff delay = initialDelay * (multiplier^retryCount).

If parent fails, child jobs not executed and marked “cancelled”.

Rate limiting (from FR‑4.2) may delay execution.

13.7 Acceptance Criteria
Create delayed job; executes after delay.

Priority job runs before lower priority when both ready.

Job fails, retries with backoff, eventually succeeds.

Parent‑child dependency works.

Bulk submission creates multiple jobs.

13.8 Open Questions
Should we support recurring jobs? Not in spec.

14. Job Queue System – FR‑4.2 Job Processing
    14.1 Feature Overview
    Executes jobs using built‑in workers or external commands, with progress, timeouts, rate limiting, and lifecycle events.

14.2 Functional Scope
Built‑in job types: HTTP request, publish MQTT message, execute system command/script.

Progress tracking (0–100%).

Job timeouts (kill after N seconds).

Rate limiting (max jobs per minute per queue).

Emit lifecycle events; trigger webhooks or scripts.

14.3 Detailed Behavior
Built‑in Workers

HTTP Request: job data contains URL, method, headers, body. Worker performs HTTP call.

Publish MQTT: job data contains MQTT connection ID, topic, payload, QoS, retain. Worker publishes.

External Command: job data contains command line. Worker spawns process, captures stdout/stderr, exit code.

Progress

For external commands, progress can be inferred from output? Not reliable; worker may report progress via a callback file or stdout marker. For MVP, progress is 0% until completed then 100%. For HTTP/MQTT, progress is 0 until done.

UI shows progress bar.

Timeouts

Per job configurable timeout (seconds). If exceeded, worker kills job (for external command, kill process; for HTTP, abort request; for MQTT, cannot abort publish but mark failed).

Rate Limiting

Per queue (queue_name field) max jobs per minute. If exceeded, jobs remain queued.

Lifecycle Events

Status changes: queued → active → completed/failed/stalled.

On each event, if configured, trigger webhook (HTTP POST with JSON event) or execute a script.

14.4 Data Requirements
Job table updated with status, progress, timestamps.

14.5 UI/UX Specifics
Job details view shows logs (stdout/stderr) for external commands.

Ability to retry, cancel, delete jobs (FR‑6.6).

14.6 Business Rules
Only one worker per job at a time.

If job timeout occurs, status = failed with timeout reason.

Webhook/script triggers are best‑effort; failures logged.

14.7 Acceptance Criteria
HTTP job executes and completes.

MQTT publish job publishes message.

External command job runs script and captures output.

Timeout kills long‑running job.

Rate limit prevents exceeding max jobs/min.

Webhook called on status change.

14.8 Open Questions
Should we support concurrency for job processing? Spec not explicit; assume sequential or limited concurrency.

15. Job Queue System – FR‑4.3 Job Persistence
    15.1 Feature Overview
    Jobs and their states persist across application restart.

15.2 Functional Scope
All job definitions and current states saved in SQLite.

On restart, jobs restored and resume processing if they were in queued/active states (active jobs may be restarted if safe).

15.3 Detailed Behavior
Job table stores all fields including status, progress, retries, timestamps.

On application start, load jobs.

Jobs that were active at shutdown are marked as stalled; user can retry them.

Queued jobs continue normally.

Delayed jobs with future delay_until remain scheduled.

15.4 Data Requirements
Job table with index on status and delay_until.

15.5 UI/UX Specifics
On restart, Job Dashboard shows restored jobs.

15.6 Business Rules
Jobs in active state after crash are considered failed/ stalled; user must manually retry (or auto‑retry if max_retries left). We choose to mark as stalled and allow retry.

15.7 Acceptance Criteria
Create job, close app, reopen; job appears with same state.

Queued job resumes processing.

Active job at shutdown becomes stalled.

15.8 Open Questions
Should active jobs be automatically restarted? Safety concerns; probably no.

16. Routing & Rule Engine – FR‑5.1 Rule Definition
    16.1 Feature Overview
    Generalized rule engine for routing between MQTT, queues, and jobs.

16.2 Functional Scope
Rules have source (MQTT topic pattern, queue, job event), condition (payload filter, header match), action (route to MQTT topic, enqueue to queue, create job, execute script).

Low latency (<10ms overhead).

16.3 Detailed Behavior
Rule definition similar to FR‑3.2 but more generic.

Source types:

MQTT topic pattern

Queue (message consumed)

Job event (e.g., job completed with status)

Condition: optional, e.g., JSON path, header match.

Action: one of: publish to MQTT, enqueue to queue, create job, execute script.

Rules stored in RoutingRule table.

Engine processes events in real time.

16.4 Data Requirements
RoutingRule table with source_type, source_pattern, condition (JSON), action_type, action_params (JSON).

16.5 UI/UX Specifics
Visual rule editor with source type dropdown, pattern input, condition builder, action type dropdown, action parameters form.

16.6 Business Rules
Evaluation order: rules are evaluated in order of creation; if multiple match, all actions executed? Or first match only? Spec doesn't say; we assume all matching rules execute.

Condition must evaluate true for action to run.

16.7 Acceptance Criteria
Create rule MQTT→job; message triggers job creation.

Create rule job event→MQTT; job completion publishes message.

Condition filters correctly.

Latency <10ms for evaluation.

16.8 Open Questions
Should rules support multiple actions? Not in spec; single action.

17. Routing & Rule Engine – FR‑5.2 Rule UI
    17.1 Feature Overview
    Visual rule editor with testing capability.

17.2 Functional Scope
Form‑based rule editor.

Ability to test rule against sample message.

17.3 Detailed Behavior
Editor uses dynamic forms based on source type and action type.

Condition builder: simple field, operator, value; or advanced JSON path expression.

“Test” button opens dialog to input sample message (JSON) and shows whether rule matches and what action would be taken.

17.4 Data Requirements
No extra data beyond rule definition.

17.5 UI/UX Specifics
Rule list with edit, delete, enable/disable.

Editor modal.

17.6 Business Rules
Test does not actually execute action; only simulates.

17.7 Acceptance Criteria
User can create rule via UI.

Test with sample message shows match/mismatch.

Rule can be enabled/disabled.

17.8 Open Questions
Should we support drag‑and‑drop visual flow? Not required.

18. General UI – FR‑6.1 Dashboard
    18.1 Feature Overview
    Overview of system status.

18.2 Functional Scope
Show active MQTT connections, broker stats, queue depths, active jobs, system resource usage.

18.3 Detailed Behavior
Dashboard widgets:

MQTT: list of active connections with status.

Broker: if running, uptime, clients, msg rate.

Queues: total depth, number of queues.

Jobs: active, queued, completed today.

System: CPU %, memory usage (of UniMQ process).

Updates every 1–2 seconds.

18.4 Data Requirements
Pull from various modules.

18.5 UI/UX Specifics
Card‑based layout.

18.6 Business Rules
None.

18.7 Acceptance Criteria
Dashboard shows all required elements.

18.8 Open Questions
None.

19. General UI – FR‑6.2 Connection Manager
    19.1 Feature Overview
    Manage saved MQTT connections.

19.2 Functional Scope
List profiles with status, connect/disconnect, edit/delete.

Show connection details.

19.3 Detailed Behavior
Table with columns: Name, Host:Port, Protocol, Version, Status (icon+text), Actions.

Connect button toggles to Disconnect when connected.

Edit opens profile editor.

Delete asks confirmation.

Details shown as tooltip or inline.

19.4 Data Requirements
Connection table.

19.5 UI/UX Specifics
As described.

19.6 Business Rules
Only one connection per profile at a time.

Can connect to multiple profiles simultaneously (if supported).

19.7 Acceptance Criteria
All actions work.

19.8 Open Questions
Should we allow simultaneous connections? Clarify.

20. General UI – FR‑6.3 Topic Tree
    20.1 Feature Overview
    Visual tree of subscribed topics.

20.2 Functional Scope
Hierarchical tree of topics from active subscriptions.

Live update when new topics appear.

Click to populate publish topic.

20.3 Detailed Behavior
Build tree from message history topics (actual topics, not filters).

New topic added as it appears.

Clicking leaf populates publish topic (FR‑1.5).

Expand/collapse.

20.4 Data Requirements
Derive from stored messages.

20.5 UI/UX Specifics
Tree view with expand/collapse.

20.6 Business Rules
Only topics with at least one message appear.

20.7 Acceptance Criteria
Tree updates live.

Click populates.

20.8 Open Questions
Should tree show subscription filters as branches? Probably not.

21. General UI – FR‑6.4 Message Viewer
    21.1 Feature Overview
    Display messages for selected topic.

21.2 Functional Scope
List of messages with pagination/infinite scroll.

Payload formatting toggle.

Message details side panel.

Click to populate publish topic.

21.3 Detailed Behavior
Viewer shows messages from history for selected topic (or all if “All Topics” selected).

Pagination: load 100 at a time, infinite scroll.

Format dropdown: JSON, Text, Hex, Base64.

Click on message row highlights and shows details in side panel.

Details include QoS, retain, timestamp, user properties.

Clicking topic or message sets publish topic.

21.4 Data Requirements
Uses in‑memory history.

21.5 UI/UX Specifics
Table or list view.

21.6 Business Rules
If history is cleared, viewer empties.

21.7 Acceptance Criteria
Displays messages correctly.

Formatting works.

Click populates.

21.8 Open Questions
Should we support filtering within viewer? Search is separate.

22. General UI – FR‑6.5 Queue Dashboard
    22.1 Feature Overview
    Table of queues with metrics and actions.

22.2 Functional Scope
List queues with depth, consumer count, rates.

Purge queue, delete queue, inspect messages.

22.3 Detailed Behavior
Table columns: Name, Durable, Depth, Consumer Count, In Rate, Out Rate.

Actions: Purge (clear all messages), Delete (remove queue and bindings), Inspect (open queue message list).

Inspect shows messages with ability to delete individual.

22.4 Data Requirements
MessageQueue table and queue contents.

22.5 UI/UX Specifics
Similar to other dashboards.

22.6 Business Rules
Purge only removes messages, not queue definition.

Delete removes queue and its messages.

22.7 Acceptance Criteria
Actions work.

22.8 Open Questions
None.

23. General UI – FR‑6.6 Job Dashboard
    23.1 Feature Overview
    Table of jobs with status, progress, retries, timeline; actions; DAG view.

23.2 Functional Scope
List jobs with status, progress, retries, timeline.

Retry, cancel, delete.

Visual representation of job flows (DAG).

23.3 Detailed Behavior
Table columns: ID, Type, Priority, Status, Progress, Retries, Created, Scheduled, Action.

Filter by status.

Actions: Retry (if failed/stalled), Cancel (if queued/active), Delete.

DAG view: visualize parent‑child relationships using graph nodes.

23.4 Data Requirements
Job table.

23.5 UI/UX Specifics
DAG view toggle.

23.6 Business Rules
Retry resets status to queued, increments retry count.

Cancel sets status cancelled.

Delete removes job record (and children? If parent deleted, children orphaned; maybe cascade).

23.7 Acceptance Criteria
Actions work.

DAG view shows dependencies.

23.8 Open Questions
Deleting parent with children: cascade or prevent?

24. General UI – FR‑6.7 Settings
    (Already elaborated in previous response; included here for completeness but not repeated.)
25. Persistence and Storage (FR‑7)
    25.1 Feature Overview
    Local storage for configurations, optional history, durable queues/jobs.

25.2 Functional Scope
All app configuration persisted.

Message history optional persistence.

Job/queue persistence default.

Optional high‑performance backend (deferred).

25.3 Detailed Behavior
Use SQLite as local database.

Tables for Connection, MessageQueue, Exchange, Binding, Job, RoutingRule, Settings, StoredMessage (if history persistence enabled).

WAL mode, indexes.

Encryption for sensitive fields.

Backup/restore via export/import.

25.4 Data Requirements
As per data model.

25.5 UI/UX Specifics
No direct UI except settings toggles.

25.6 Business Rules
Durable queues/jobs always persisted.

History persistence optional.

25.7 Acceptance Criteria
Data survives restart.
