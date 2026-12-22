# UniMQ – Product Requirements and Core Workflows

## 1. Product Overview

UniMQ is a secure, cross-platform MQTT desktop application for connecting to brokers, subscribing to topics, publishing messages, inspecting payloads, managing message history, and monitoring real-time MQTT communication.

The application must remain clean, modular, scalable, secure, and maintainable. The current repository represents a Phase 1 MQTT desktop prototype with partially implemented workflows.

## 2. MQTT Broker Connection

| Configuration | Description |
|---|---|
| Connection name | User-defined broker profile name |
| Host | Broker hostname or IP address |
| Port | Broker port |
| Username | Optional authentication username |
| Password | Optional authentication password |
| Client ID | User-defined or automatically generated identifier |
| MQTT version | MQTT 3.1.1 and 5.0 |
| Transport | TCP, TLS, WebSocket, secure WebSocket |
| Keep alive | Connection keep-alive interval |
| Clean session / start | Protocol-specific session configuration |
| Connection timeout | Maximum connection waiting time |
| Auto reconnect | Automatic reconnection configuration |
| TLS | Encrypted broker communication |
| CA certificate | Certificate authority certificate upload |
| Client certificate | Client certificate upload for mutual TLS |
| Private key | Client private key upload |
| Key passphrase | Optional private key passphrase |
| Certificate verification | Server certificate and hostname verification |

### 2.1 Secure Connection Management

- Support authenticated and anonymous connections, TLS and mutual TLS (mTLS).
- Support PEM, CRT, CER, KEY, P12 and PFX certificate formats where compatible with the transport implementation.
- Validate certificate formats, expiration dates and certificate/key compatibility.
- Enable server certificate and hostname verification by default.
- Store credentials and private keys securely using operating-system secure storage where available.
- Never expose credentials or private keys in logs or default profile exports.
- Support multiple simultaneous connections with independent connection states.
- Support automatic reconnection with exponential backoff.
- Support saving, editing, duplicating, deleting, importing and exporting broker profiles.
- Ensure Save & Connect always targets the intended broker profile.
- Display connection health, status and actionable errors.

## 3. MQTT Topic Management

### 3.1 Hierarchical Topic Tree

Automatically construct a real-time hierarchical tree from received MQTT topic paths, preserving exact topic names and separating each broker connection.

Example:

```text
MQTT Broker
├── factory
│   ├── building-01
│   │   ├── floor-01
│   │   │   ├── temperature: 28.5
│   │   │   └── humidity: 64
│   │   └── floor-02
│   │       └── temperature: 26.2
│   └── building-02
│       └── status: Online
└── devices
    ├── sensor-001
    │   ├── status
    │   └── telemetry
    └── sensor-002
        └── status
```

### 3.2 Topic Operations

- Discover topics automatically from received messages; do not assume the broker exposes a complete topic inventory.
- Maintain independent topic trees per connection.
- Support nested topics within MQTT protocol limits, including nodes that contain both messages and child topics.
- Expand and collapse individual branches or the entire tree.
- Search, filter and sort topics.
- Support wildcard subscriptions (`+` and `#`).
- Display latest payloads, message counts, timestamps and activity heatmaps.
- Support favorites, persistent pins and subscription presets.
- Copy topic names, complete topic paths, individual payloads and available data under selected branches.
- Export selected topic data.
- Populate the Publish panel automatically when a concrete topic is selected.

## 4. Payload Inspection and Copy Operations

### 4.1 Supported Formats

| Format | Display capability |
|---|---|
| JSON | Formatted hierarchical tree |
| Plain text | Readable text viewer |
| XML | Structured XML viewer |
| HEX | Hexadecimal representation |
| Base64 | Encoded and decoded views |
| Binary | Raw byte inspection |
| Numeric | Numeric value display |
| Boolean | True/false display |
| CSV | Tabular viewer |
| YAML | Structured hierarchical viewer |
| Unknown | Raw payload inspection |

Preserve original payload bytes. Automatically detect formats where possible and allow manual format selection when detection is ambiguous.

### 4.2 Structured Payload Tree

For a JSON message received on `devices/sensor-001/telemetry`:

```json
{
  "deviceId": "sensor-001",
  "status": "online",
  "telemetry": {
    "temperature": 28.5,
    "humidity": 64,
    "battery": 92
  },
  "location": {
    "building": "building-01",
    "floor": 1
  }
}
```

Display the payload as an expandable hierarchy:

```text
Object
├── deviceId: "sensor-001"
├── status: "online"
├── telemetry
│   ├── temperature: 28.5
│   ├── humidity: 64
│   └── battery: 92
└── location
    ├── building: "building-01"
    └── floor: 1
```

### 4.3 Format-Aware Copying

- Copy the selected topic path independently of its payload.
- Copy complete original text payloads without modification.
- Copy formatted payloads in the selected representation.
- Copy individual properties, values, nested objects and arrays.
- Copy JSON property paths and support JSONPath extraction.
- Copy selected topic branches using an explicit structured representation that preserves topic paths and payload types.
- For binary data, provide lossless HEX or Base64 copying and raw-byte export.
- Preserve data types and avoid unintended transformations.
- Support payload diff, inferred JSON schemas, validation, replay and persistent message pins.

## 5. Subscription Management

- Subscribe and unsubscribe dynamically using individual or multiple topic filters.
- Support single-level and multi-level wildcards and QoS 0, 1 and 2.
- Maintain independent subscription states per connection.
- Support saved subscription presets and session-aware restoration after reconnect.
- Display subscription acknowledgements and errors.
- Prevent unnecessary duplicate subscriptions.
- Support MQTT 5 subscription options and topic alias resolution.

## 6. Message Publishing

- Populate the publish topic from the selected topic tree node or allow manual entry.
- Support text, structured and binary payloads.
- Support QoS 0–2, retained messages and MQTT 5 message properties.
- Support payload formatting, validation, templates and presets.
- Support message replay and publishing history.
- Reject invalid topic names and wildcard publish destinations.
- Display publishing status and errors, distinguishing client submission, broker acknowledgement where applicable, and observed receipt.

## 7. Message History

- Maintain configurable per-topic and global history limits.
- Support in-memory and persistent history.
- Store timestamps, direction, QoS, retain flags and payload sizes.
- Support filtering, sorting, pause and resume, and persistent message pins.
- Support clearing individual topic or broker-specific history.
- Maintain configurable retention policies and bounded memory and disk consumption.
- With a per-topic limit of 50, receiving 60 messages must retain the latest 50 in ordinary topic history.

## 8. Message Search

- Search topic names using MQTT wildcards.
- Search payload content using text, regular expressions and JSON properties.
- Filter by date range, QoS and direction.
- Combine topic and payload conditions.
- Highlight matches and support saved searches.
- Search persisted message history.

## 9. Message Export and Live Streaming

- Export individual messages, selected topics, topic branches and broker-specific messages.
- Support JSON, NDJSON, CSV and raw payload formats where applicable.
- Stream filtered messages to files with one JSON object per line for NDJSON.
- Support topic and payload filters, transformation previews, file rotation and size limits.
- Support interruption recovery and explicit start/stop controls.
- Preserve message integrity during export.

## 10. Desktop Operations

- Multiple simultaneous broker connections.
- Persistent profiles, workspaces, application settings and history.
- Connection health dashboard and live throughput statistics.
- Configurable themes, keyboard shortcuts and command palette.
- Application logs, error monitoring and secure local storage.
- Application state restoration after restart.
- Windows, macOS and Linux support with platform-specific installers.

## 11. End-to-End Workflows

| # | Workflow | Expected result | Current source status |
|---|---|---|---|
| 1 | Connect, subscribe and publish | Save a profile, connect, subscribe with a wildcard, publish and observe receipt. | Partial: Save & Connect may target the wrong profile; Publish panel unwired. |
| 2 | Embedded MQTT broker | Start a local broker and exchange messages with external clients. | Planned for Phase 2. |
| 3 | MQTT message routing | Match topic and payload conditions, enqueue a message and inspect it. | Planned across queue and rule engine phases. |
| 4 | Delayed job scheduling | Schedule a publish, track completion and observe receipt. | Planned for Phase 4. |
| 5 | Bounded message history | Receive 60 messages with a per-topic limit of 50 and inspect the latest 50. | Partial: global in-memory buffer only. |
| 6 | Live file streaming | Select a file and filters, stream NDJSON and stop writing. | Placeholder. |
| 7 | Stored message search | Combine topic wildcard and payload query to retrieve matching messages. | Placeholder. |
| 8 | State restoration | Restore profiles, settings, workspaces and persisted history; later restore queues, jobs and rules. | Partial: profiles and history held in memory. |
| 9 | Topic-based publishing | Select a topic, populate the Publish panel, send and verify receipt. | Partial: topic selection exists; publishing unwired. |

## 12. Core Application Data Flow

External MQTT broker → Connection management → MQTT event processing → Payload detection and parsing → Topic tree, history and live inspection → Copy, search, export and publish operations.

## 13. Architecture and Development Standards

- Apply separation of concerns, feature modularity, SOLID, DRY, KISS and YAGNI principles.
- Maintain strict type safety and centralized MQTT connection management.
- Use event-driven message processing and independent broker connection contexts.
- Secure credentials, certificates and persisted sensitive data.
- Maintain centralized error handling and structured, redacted logging.
- Use incremental topic tree updates and virtualized rendering for large datasets.
- Ensure bounded memory usage, non-blocking processing, backpressure and overload protection.
- Support graceful connection and application shutdown.
- Maintain reusable components and comprehensive unit, integration, E2E, security and performance tests.
- Avoid hardcoded credentials, mock production functionality, duplicate business logic and unnecessary dependencies or abstraction layers.

## 14. Development Priorities

| Priority | Module | Scope |
|---|---|---|
| P0 | MQTT connection | Host, port, credentials, TLS and certificates |
| P0 | Connection security | Authentication, encryption and secure storage |
| P0 | Subscriptions | Wildcards, QoS and subscription lifecycle |
| P0 | Topic explorer | Real-time hierarchical topic tree |
| P0 | Payload viewer | Structured inspection and format detection |
| P0 | Copy operations | Topic paths, payloads, properties and branches |
| P0 | Publishing | Topic-based publishing and validation |
| P1 | History | Bounded and persistent message history |
| P1 | Persistence | Profiles, settings and workspaces |
| P1 | Search | Topic and payload search |
| P1 | Export | File export and live streaming |
| P1 | Monitoring | Connection health and throughput |
| P2 | Embedded broker | Local MQTT broker |
| P2 | Message queues | Queue management |
| P2 | Rule engine | Conditional message routing |
| P2 | Job scheduler | Delayed and scheduled publishing |

## 15. Final Implementation Objective

Build UniMQ as a production-grade MQTT desktop client and message exploration platform.

**Connect → Subscribe → Receive → Organize → Inspect → Copy → Publish → Persist → Search → Export**

Prioritize secure MQTT connectivity, hierarchical topic exploration, structured payload visualization, format-aware copying and reliable publishing. Support future embedded broker, message queue, rule engine and scheduling capabilities without significant restructuring of the core application.

## Scope Notes

Implementation statuses are based on the supplied repository summary and have not been independently verified. Additional payload formats and development priorities are proposed enhancements. Local file references, line-number references, application layout and project directory structure are intentionally excluded.
