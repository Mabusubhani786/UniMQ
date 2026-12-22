# UniMQ — Production-Grade System Architecture

| Attribute | Value |
|---|---|
| Product | UniMQ |
| Document version | 1.0 |
| Status | Proposed architecture baseline; requires decision approval and implementation verification |
| Requirements baseline | UniMQ_PRD_v1.0.md (17 features, F01–F17; SEC, REL, E2E and Q requirements) |
| Deployment | Local-first cross-platform desktop application: Windows, macOS and Linux |
| Architecture | Modular monolith with isolated UI, privileged application core, bounded execution workers and local transactional storage |
| Protocols | MQTT 3.1.1 and MQTT 5.0 over TCP, TLS, WebSocket and secure WebSocket |
| Release boundary | F01–F13 core; F14–F17 later, gated by product decisions |
| Technology selection | Runtime-independent contracts; embedded SQLite-compatible encrypted storage proposed; framework and library choice subject to repository and compatibility audit |

## Table of contents

1. Architecture objectives and principles
2. Architectural decisions and scope
3. System context and runtime topology
4. Logical modules and contracts
5. Command, event and concurrency architecture
6. Secure MQTT connection and TLS architecture
7. Subscription and publishing lifecycle
8. Ingestion, topic tree and payload processing
9. Local data, retention and persistence architecture
10. Search, copying and file export architecture
11. Workspaces and desktop lifecycle
12. Security architecture and threat model
13. Resilience, performance and capacity
14. Observability and operations
15. Future embedded broker, queues, rules and scheduler
16. Delivery, testing and release gates
17. PRD traceability and decision register
18. References

## 1. Architecture Objectives and Principles

UniMQ is a desktop MQTT client, not a hosted broker, cloud control plane or multi-tenant SaaS. Its architecture must safely connect to independent brokers, receive and publish real protocol traffic, inspect potentially hostile payloads, persist bounded local data and export selected information without mixing credentials, targets or records.

### 1.1 Architectural quality attributes

| Attribute | Design requirement |
|---|---|
| Security | Least-privilege UI; profile-scoped CA trust and client credentials; verified TLS; no silent downgrade; safe parsing; protected secrets and local data |
| Correctness | Immutable target identity; connection-generation fencing; protocol-aware QoS and session semantics; exact raw bytes and topic paths |
| Reliability | Durable configuration, atomic history/index changes, bounded recovery, explicit unknown outcomes and accounted overload |
| Modularity | Domain contracts independent of renderer, MQTT library, database and OS adapters; modules have explicit data ownership |
| Scalability | Concurrent independent connections; fair scheduling; count/byte/time budgets; bounded parsing/export and incremental rendering |
| Portability | Platform adapters for key storage, filesystem, clipboard, certificate trust, packaging and lifecycle |
| Operability | Redacted structured events, per-connection counters, recoverable failure categories and safe diagnostic export |
| Maintainability | Versioned contracts, schema migrations, automated test suites and dependency/security lifecycle |

### 1.2 Non-negotiable invariants

1. An outbound operation has an explicit, immutable target profile, profile revision where relevant, and live connection generation. UI selection is never an implicit execution target.
2. A rejected or invalid TLS handshake cannot initiate an unencrypted fallback; custom CA files do not modify global OS trust implicitly.
3. Only successful MQTT CONNACK makes a session connected. Verified transport and broker authentication are independent state dimensions.
4. Exact raw payload bytes and exact valid topic names are canonical; display, parsing, extraction and export transformations never rewrite them.
5. MQTT packet IDs are session-scoped, reusable protocol identifiers, not global record IDs. Incoming duplicates are observable; matching payload bytes do not prove duplicates.
6. QoS acknowledgement does not prove final subscriber consumption. Crash/network ambiguity is represented as unknown, not assumed success or automatic application-level retry.
7. Local stored data, event queues, search, parsing, logs, streams and pins have finite budgets; bounds include bytes, not only counts.
8. Renderer and parser cannot directly access raw credentials, arbitrary filesystem operations, unrestricted sockets or database handles.
9. A committed persistent record cannot be represented as durable before the actual durable-commit policy is satisfied.
10. Future features cannot silently change initial-release authorization, listener exposure or automatic send behavior.

## 2. Architectural Decisions and Scope

### 2.1 Recommended model

Choose a **local-first modular monolith** with process isolation where justified by security or blocking work. Ship one desktop distribution; service/module boundaries are internal, not independently deployed microservices. The architecture has an OS-managed lifecycle and a privileged application core, with network and storage ownership deliberately isolated from presentation.

This avoids local HTTP ports, external identity providers, message brokers, Redis, distributed databases, container orchestration and cloud dependencies for the core release. MQTT broker connections remain actual external network integrations.

| Decision | Proposed baseline | Reason / alternative |
|---|---|---|
| ADR-01 Architecture style | Modular monolith, typed ports/adapters, explicit domain services | Simple installation and failure model. Microservices add IPC/network/key management complexity without a confirmed need |
| ADR-02 Runtime isolation | Sandboxed UI; trusted core; bounded network/event loop and worker execution; separately sandbox hostile parsers where OS/runtime permits | Preserve UI responsiveness and limit untrusted code/data impact |
| ADR-03 Communication | Versioned typed IPC/commands and bounded internal events; no public REST server | Local trust boundary rather than unnecessary network API |
| ADR-04 Persistence | Local encrypted SQLite-compatible transactional store with one coordinated writer; bounded readers/snapshots | Atomic history/index/retention, offline operation; alternative embedded transactional engine only if it satisfies same guarantees |
| ADR-05 Key storage | OS-backed secure vault with random database key and protected client key material; no plaintext fallback | Profile data stays portable only through deliberate export, not raw secrets |
| ADR-06 TLS | TLS 1.2/1.3 verified path and server identity; system or explicit profile custom CA; optionally approved combined trust | Private CA usable without disabling verification |
| ADR-07 Flow control | Per-profile fair bounded queues with admission accounting; separate control and message lanes | Prevent noisy connection or slow consumer from freezing application |
| ADR-08 Delivery | Live observation and protocol outcomes, not universal exactly-once persistence or publish | MQTT and local storage failure boundaries differ |
| ADR-09 Extensibility | In-process contracts and durable later workflows; optional isolated embedded-broker runtime | Core does not depend on unapproved queue/job/rule semantics |
| ADR-10 Runtime/framework | Preserve compatible existing runtime if secure; audit before framework migration | Existing codebase not independently inspected. Electron-style sandbox or equivalent native capability model acceptable |
| ADR-11 Local instance ownership | One writer/application-core owner per OS user data directory; additional launches attach/focus or fail clearly | Avoid concurrent claims and filesystem/DB corruption; multi-window UI shares core |
| ADR-12 Data protection | Encrypt persistent sensitive history/configuration by default using vetted embedded encryption; protected temp/journals/backups; approve usable fallback before shipping | Stronger recommendation than unresolved PRD Q03; never offer hidden unencrypted downgrade |

All ADRs are proposed architecture decisions, not confirmed implementation. P0 safety constraints apply regardless of chosen framework. Do not build custom cryptography, TLS, MQTT protocol engines or SQL encryption.

### 2.2 Scope boundaries

- **Core:** profiles, TLS and CA import/mTLS, subscriptions, topics, inspection/copy, publish and replay, history, queries, exports, workspace restore, monitoring and desktop distribution.
- **Later:** local broker listener, message queues, conditional rule engine and scheduler. Design extension contracts now, implement only after Q13–Q15 are approved.
- **Excluded:** cloud sync, users/tenants/roles database, hosted backend, public remote API, remote service administration, arbitrary scripts, third-party telemetry, always-on scheduler service, device provisioning. OS user ownership and remote broker authorization are existing boundaries.

## 3. System Context and Runtime Topology

### 3.1 Context diagram

```mermaid
flowchart LR
  O[Desktop operator] --> UI[UniMQ desktop]
  UI <-->|MQTT 3.1.1 or 5.0 over TCP TLS WS WSS| B1[External broker A]
  UI <-->|Independent session| B2[External broker B]
  UI <-->|Protected references and key access| K[OS credential store]
  UI <-->|Explicit import export| FS[OS-authorized local files]
  UI <-->|Local records and settings| S[(Encrypted local store)]
  EC[External MQTT clients] -. Later approved listener .-> LB[Embedded broker runtime]
  UI -. Later lifecycle commands .-> LB
```

### 3.2 Container and trust-boundary view

```mermaid
flowchart TB
  subgraph D["UniMQ desktop distribution"]
    U["Sandboxed presentation / renderer"]
    G["Typed capability gateway"]
    C["Application core / command coordinator"]
    PM["Profiles and session registry"]
    SM["Subscription and publish services"]
    IN["Ingress and event admission"]
    PJ["Topic and history projections"]
    S["Storage coordinator"]
    W["Restricted parse/query workers"]
    E["Export coordinator / bounded writer"]
    DI["Metrics and redacted diagnostics"]
    A["OS adapters / credential and TLS provider"]
    N["MQTT transport adapter per live session"]
    U <-->|Validated commands and paged deltas| G
    G <--> C
    C --> PM
    C --> SM
    PM --> A
    PM --> N
    SM --> N
    N --> IN
    IN --> PJ
    PJ --> S
    C --> W
    C --> E
    E --> S
    C --> S
    C --> DI
    IN --> DI
    S --> DI
  end
  N <-->|Network per explicit broker profile| B[External MQTT brokers]
  A <-->|OS authorization| K[Key store and trust store]
  S <--> DB[(Local encrypted storage)]
  E --> F[User-authorized export destination]
```

| Boundary | Privileges and restrictions |
|---|---|
| Presentation | Read paged/scoped views; submit allowlisted commands with stable target; render inert data. No MQTT sockets, direct database/FS, raw key-store read, unrestricted IPC or arbitrary process execution |
| Capability gateway | Validate schemas, sender/origin, command permissions, request IDs, budgets and destination handles. Reject unknown commands/fields. Sanitize responses. No generic file/SQL/socket bridge |
| Application core | Own configurations, revisions, session lifecycle, domain transactions and policies. Privileged; minimal trusted code |
| Network adapter | Own broker-specific protocol library instance, sockets and TLS config; only access scoped connection credentials when making connections; emits normalized events |
| Parse/query workers | Receive bounded message bytes or immutable snapshots; no credentials; no network, shell, arbitrary filesystem or custom script execution. Process sandbox where supported; terminate stuck worker. Worker threads alone are not a security sandbox |
| Storage coordinator | Sole writer authority; local store and keys; parameterized repository operations. Restricted readers have no arbitrary SQL surfaced to renderer |
| Export writer | Access only authorized file handle, bounded transformed record stream and stream metadata; no key-store access or arbitrary path concatenation |
| OS adapters | Mediate key storage, certificate selection, trust, file picking, clipboard, updates and lifecycle. Active UI cannot request retrieval of arbitrary secrets |

A desktop web runtime must enable sandbox and context isolation, disable Node/runtime integration in untrusted renderer, block remote navigation and new windows unless approved, adopt restrictive CSP, deny permissions by default and validate each IPC sender. Native runtimes must provide equivalent capability enforcement. Workers operating without true sandbox isolation remain trusted code and must use hardened parsers; do not misrepresent a thread as containment. Never disable sandbox/web security to fix connectivity.

### 3.3 Deployment topology

- One installation and one core owner per user-data store. OS user-specific directories and ACLs; no shared network filesystem or externally accessible database.
- Each broker profile maintains its own transport, MQTT protocol state, reconnect timer, desired subscriptions and negotiated capability set. A bounded registry supports concurrent connections.
- Multiple views/windows consume a common scoped read model; closing a view does not necessarily close its connection. Application quit follows lifecycle §11.
- External MQTT brokers may be local, LAN or remote. No port or firewall changes required by core UniMQ beyond outbound connections. Later broker listener remains opt-in.
- Runtime/library and architecture support must be proven on each approved OS/CPU combination. Package signing, native dependency support and secure key-store access are release gates.

## 4. Logical Modules and Ownership

Domain logic is organized around capability ownership, with dependency inversion and versioned ports. Frameworks, database drivers and MQTT SDKs live behind infrastructure adapters; no UI component directly imports them. API contracts below are conceptual names, not public HTTP routes.

| Module | PRD | Authoritative data / responsibility | Primary commands/events |
|---|---|---|---|
| Profile Management | F01, F11 | Profile ID, display name, revisions, immutable config snapshots, import/export and deletion state | SaveProfile, DuplicateProfile, ImportProfiles, ExportProfiles, DeleteProfile; ProfileChanged |
| Security & Credentials | F02 | Profile-scoped trust/identity versions, vault references, cert metadata, TLS policy | ImportTrust, ImportClientIdentity, RotateCertificate, ForgetSecret; TrustChanged |
| Connection Manager | F01, F02 | Registry, network generation, session epoch, lifecycle/cancel, negotiated capabilities | Connect, CancelConnect, Disconnect, Reconnect; ConnectionChanged |
| MQTT Adapter | F01, F03, F07 | Protocol client/session, packet IDs, aliases, QoS handshake, transport callbacks | connect/subscribe/unsubscribe/publish/disconnect; protocol events |
| Subscription Service | F03 | Desired filter revisions, granted/actual state, session reconciliation | SetSubscriptions, RemoveSubscriptions, SavePreset; FilterOutcome |
| Publish Service | F07 | Drafts/templates, immutable operation intents, outcome tracking, replay | PreparePublish, Publish, ReplayDraft; PublishOutcome |
| Ingress & Admission | F04, F08, F10 | Receive event normalization, ordering, bounded fan-out, gaps | MessageObserved, AdmissionRejected, CoverageChanged |
| Topic Projection | F04 | Per-profile trie, exact concrete names, latest available reference, counts and heatmap | GetChildren, SearchTopics, PinTopic; TopicDelta |
| Payload Inspection | F05 | Derived view cache, detection, safe parser, diff/schema/validation | Inspect, Compare, InferSchema, Validate; InspectionReady |
| Copy & Extraction | F06 | Explicit representation/path evaluation and clipboard mediation | PrepareCopy, CopySelection |
| History & Retention | F08 | Immutable observations, outbound linkage, ordinary history/pins and quotas | AppendBatch, GetMessage, ClearHistory, PinMessage; HistoryCommitted |
| Query & Search | F09 | Query plans and cursors, saved searches; derived indexes owned with history | RunSearch, CancelSearch, SaveSearch; QueryPage |
| Export & Live Stream | F10 | Authorized destination, snapshot selection, stream/segment state and recovery counters | PlanExport, StartExport, StartStream, StopStream; ExportProgress |
| Workspace & Preferences | F11, F13 | Views, settings, labels, shortcuts and non-secret workspace references | SaveWorkspace, RestoreWorkspace, UpdatePreferences |
| Persistence Coordinator | F08, F11 | Transaction boundary, migrations, checkpoints, health, key-backed open/close | Transact, ReadSnapshot, Checkpoint, Recover |
| Observability | F12 | Bounded redacted logs, metrics, error categories and audit outcomes | ReportEvent, GetHealth, PrepareDiagnostics |
| Desktop Platform | F13 | Instance lock, permission adapters, OS lifecycle, package/update policy | PickFile, PickDestination, WriteClipboard, Shutdown |
| Later Broker Host | F14 | Local listener runtime and client status | StartLocalBroker, StopLocalBroker |
| Later Queue | F15 | Queue identity, entries, quotas, claim state if approved | Enqueue, InspectQueue |
| Later Rules | F16 | Immutable rule revisions, evaluation and routing outcomes | SaveRule, EnableRule, EvaluateObservation |
| Later Scheduler | F17 | Job plans, occurrence/claim states and execution history | Schedule, CancelJob, ExecuteDueJob |

### 4.1 Dependency rules

- Presentation → capability gateway → application use cases → domain-owned interfaces. Infrastructure adapters implement these interfaces; domains do not depend on renderer, SQL driver, transport library or file dialog.
- Connection manager composes credential policy and transport adapter; credential vault does not depend on connection manager. Profile repository may reference trust versions and vault references but never raw dependencies from network code.
- Ingress publishes immutable observations; topic, history, live stream and later rules subscribe through explicit bounded lanes. Topic explorer is not source of truth for broker access.
- History owns message writes/index changes. Query/export read via scoped snapshots; no other module writes history records directly.
- Copy/search/rule evaluation share safe topic/filter and JSON path primitives where their semantics match; version the grammar, do not reuse MQTT subscription options for unrelated query operators.
- Events must not become an unbounded global bus or a hidden circular orchestrator. Use explicit commands for state changes, events for committed/observed facts; synchronous domain invariants stay within transactions. No arbitrary plugin execution in core.

## 5. Command, Event and Concurrency Architecture

### 5.1 Identity and fencing

| Identity | Purpose |
|---|---|
| installation/data-store ID | Local storage ownership; never sent to external broker automatically |
| profileId | Immutable generated ID; profile rename/import name collision cannot retarget data |
| profileRevision | Monotonic configuration version checked by compare-and-set |
| connectionGeneration | New unique token every physical connection attempt, including reconnect; stale callbacks dropped |
| sessionEpoch | Logical MQTT session continuity identity; may survive physical reconnect only when both sides have consistent session state |
| clientId | MQTT broker-visible identity; scoped to broker session, not application record identity |
| operationId / requestId | Stable UI/command correlation and duplicate submission guard; distinct for deliberate new operation |
| messageId | Immutable local ID per accepted observation; never derived from payload or MQTT packet ID |
| ingestSeq | Writer-assigned monotonic local ordering key; allows gaps; distinct from wall clock and broker time |
| exportId / streamId / jobId | Independent lifecycle identities and immutable scopes |
| trustRevision / credentialRevision | Versioned trust and identity references captured for attempt |

When commands conflict, serialize per profile or use compare-and-set on the owning entity. Background retries capture explicit profile revision, desired connection intention and generation; verify still current before opening network handles. Delete uses tombstone and generation invalidation before resource cleanup. A new UI selection changes views only.

### 5.2 Internal command envelope

Example logical schema; actual serialization/validation chosen during implementation.

```typescript
type ProfileTarget = {
  profileId: string;
  expectedRevision?: number;
  connectionGeneration?: string; // required for live commands
};
type Command<T> = {
  schemaVersion: 1;
  requestId: string;
  kind: string;                 // allowlisted discriminated union
  target?: ProfileTarget;
  args: T;
};
type Result<T> =
  | { requestId: string; ok: true; result: T }
  | { requestId: string; ok: false; error: SafeError };

type SafeError = {
  code: string; category: string;
  retryable: boolean;
  safeMessage: string;
  operationId?: string;
  // never include raw exception, secret or untrusted payload
};
```

- Reject missing/unknown required fields, invalid enum, invalid UTF-8/topic/filter, oversized binary or excessive nested structures before use. Reject unknown command versions/types.
- Sender identity and view/profile scope are trusted from gateway context, not caller-supplied actor string.
- Live publish/subscription/disconnect requires expected generation; stale target returns CONFLICT_STALE_CONNECTION. Configuration edits require expected revision. Retry duplicate requestId only within bounded idempotency record; conflicting body returns conflict; durable dedupe for persisted commands where required.
- Binary payload transfer uses length-checked bytes/transferable buffers or bounded chunks, never implicit UTF-8 conversion. A mutable IPC byte buffer is copied or ownership-transferred before accepting intent.
- Commands are asynchronous; cancellation accepted before irreversible side effect only. Return safe result/operation reference and publish relevant status events. Timeout of caller is not proof underlying work was canceled.
- Use capability handles from trusted file dialog; never allow arbitrary renderer path reads. Stream handles scoped to purpose, expiry and window/core session.
- Paged queries bind cursor to profile, query hash, expiry, snapshot boundary. Rate-limit IPC per sender and max in-flight commands to avoid flooding privileged process.

### 5.3 Event contracts and ordering

```typescript
type Envelope<T> = {
  version: 1;
  eventId: string;
  type: string;
  occurredAtUtc: string;
  profileId?: string;
  connectionGeneration?: string;
  operationId?: string;
  ingestSeq?: string;           // lossless integer serialization
  data: T;
};
type Observation = {
  messageId: string;
  profileId: string;
  connectionGeneration: string;
  sessionEpoch: string;
  topic: string;                // exact resolved name
  payload: Uint8Array;
  direction: "inbound" | "outbound";
  qos: 0 | 1 | 2;
  retain: boolean;
  dup?: boolean;
  observedAtUtc: string;
  protocolMetadata: Readonly<Record<string, unknown>>;
  publishOperationId?: string;
};
```

| Event | Emission point | Reliability and consumers |
|---|---|---|
| ConnectionChanged | After authoritative state transition | Sequenced state deltas; renderer detects gaps and fetches snapshot |
| MessageObserved | Valid MQTT delivery normalized and admitted | Live observation, not durability promise; topic/stream lanes independently account |
| HistoryCommitted | DB transaction successfully commits under durable storage policy | Authoritative retained-data change, search index coherent within transaction |
| HistoryGap | Capacity, retention trim or persistence failure | Explicit coverage/counter, reason, time/scope; no invented exact dropped IDs when unknowable |
| PublishOutcome | Protocol callback/terminal local failure | Operation state authoritative; late callback cannot overwrite newer target |
| FilterOutcome | Matching SUBACK/UNSUBACK or uncertainty | Desired and confirmed state separated; per-filter result |
| ExportProgress | Writer progress/checkpoint | Coalesced UI progress; durable checkpoint distinguishes committed file position |
| RuleEvaluated / JobOutcome | Later service claim/action result | Versioned and durable according to approved later policy |

Use per-connection ordering on receipt and per-owner ordering of command state. Cross-broker chronology is observed local order, not a broker-global order. Prioritize connection control, ACK handling, cancellation and health over display updates. Coalesce UI deltas only; sequence-gap detection and snapshot resync ensure UI never falsely represents complete ingest. No promise that an in-memory event survives process crash. For later durable cross-module actions use transactionally stored outbox/inbox or same-store atomic transaction, keyed action IDs; do not introduce an external bus for local execution.

### 5.4 Concurrency model

- Core command coordinator has short nonblocking state transitions; never hold profile lock while waiting for network, file dialog, user prompt, parsing or long DB query.
- One serialized lifecycle lane per profile, one protocol owner per physical session, bounded interconnection fair scheduler; no global lock held during broker handshake.
- One storage writer lane with bounded transaction batches and priority for config/security/control; read-only snapshots/query worker pool. Never hold write transaction across external effects.
- Fixed, budgeted parser/query worker pool with cancellation and time limits; process kill/recreate if uncooperative.
- Separate export writer per active authorized stream within global worker/file-descriptor budget; one writer per destination.
- Locks ordered by documented ownership; prefer single-writer actors and compare-and-set. Disk/io cancellation checks before commit; committed event cannot be rolled back by UI close.
- Limit per-profile and aggregate queues by count and bytes; weighted fair scheduling with control lane reserved. See §13 for overload and budgets.

## 6. Secure MQTT Connection and TLS Architecture

### 6.1 Transport and capability matrix

| Transport | Handshake | TLS trust/identity |
|---|---|---|
| TCP | TCP → MQTT CONNECT/CONNACK | Explicit plaintext; warn, never auto-fallback |
| TLS | TCP → verified TLS → MQTT | System/custom CA and optional mTLS |
| WS | TCP → WebSocket upgrade with MQTT subprotocol → MQTT | Explicit plaintext; warn |
| WSS | TCP → verified TLS → WebSocket upgrade → MQTT | Same profile trust policy as TLS; no bypass through HTTP/WebSocket path |

Support protocol 3.1.1 and 5.0 explicitly. Validate host/IP (including IPv6), port, WebSocket path, protocol, UTF-8 fields, client ID, keepalive, timeout, clean session/start, expiry and credentials. Use standard MQTT and TLS libraries. Reject unsupported/unsafe options before side effects. Do not follow cross-host redirects or emit credentials to a different endpoint automatically. User-entered credentials in endpoint query/path must be protected as secrets or disallowed according to policy.

### 6.2 Certificate and credential architecture [P0]

| Material | Validated representation | Storage and access |
|---|---|---|
| CA certificate file | X.509 PEM or DER in compatible .pem, .crt, .cer; bounded CA bundles | Canonical certificate bytes within protected profile-scoped storage, immutable trust version and fingerprint; not a private key |
| Client certificate / chain | PEM/DER .pem/.crt/.cer as supported | Protected client identity version, chain and metadata; role separate from trust |
| Client private key | Compatible .key/.pem; encrypted key passphrase where supported | OS vault or key-wrapped authenticated encrypted blob; no raw export or renderer access |
| PKCS#12 identity | Compatible .p12/.pfx with password; select matching key and chain | Parse with vetted library in protected context; protect original/container or extracted key; no implicit global import |
| Username/password, key passphrase | Secret value validated/accepted by scoped use | Vault-backed reference or session-only memory; no plaintext DB/log/config |
| Trust mode | System-only or custom-only proposed baseline; combined trust Q01 | Stored on profile revision; never hidden widening of trust |

A CA certificate anchors trust in the broker's server-authentication chain. It does not authenticate UniMQ to the broker. mTLS uses a separate client certificate and matching private key. A custom CA import is trust authorization by the local operator, not proof the actual broker is trusted until handshake.

### 6.3 CA import and rotation sequence

```mermaid
sequenceDiagram
  actor U as Operator
  participant G as Capability Gateway
  participant F as OS File Adapter
  participant C as Certificate Service
  participant V as Protected Vault/Store
  participant P as Profile Service
  U->>G: Import CA file(profileId, revision)
  G->>F: Open bounded authorized selection
  F-->>C: Read selected bytes
  C->>C: Parse X.509; check role, bounds, validity
  C-->>U: Safe subject/issuer/fingerprint preview
  U->>G: Confirm trust replacement
  G->>V: Store new versioned CA material
  V-->>P: New trust reference
  P->>P: CAS profile revision and commit
  P-->>U: Saved trust; reconnect to apply
  Note over V,P: Failed validation/CAS retains old valid settings
```

- Determine encoding/content, not file extension; reject invalid/corrupt cert, private key submitted as CA, oversize bundle or unsupported format. Validate CA basic constraints/key usage according to trust role, validity and approved algorithms; trust anchors have role-specific validation. Explicit support for self-issued leaf trust is an open policy, not generic acceptance.
- Check client identity certificate/key correspondence and passphrase; include needed chain. Never transmit material from CA selection to unrelated certificate slot or unrelated profile.
- Snapshot imported bytes; do not re-read mutable external source path at every connect. Preserve old version until no profile or live snapshot references it. Import of missing file, canceled picker, mismatch or transaction failure leaves original revision intact.
- Use staged vault/store creation followed by CAS metadata commit. Vault and database are not one atomic transaction: record staged reference, compensate on failure/restart only after reference check; garbage-collect orphaned versions idempotently. Secure references unguessable/scoped and never reusable through imported profile data.
- Preview non-secret metadata and SHA-256 fingerprint; do not show private bytes/passphrase. Expiration alerts recommended; actual expiry/identity/chain must be checked at handshake, not cached preview alone.
- Rotation creates new revision; active connection remains authenticated with earlier revision and visibly marked pending reverify; explicit reconnect closes old transport and uses new trust. Never relabel old session as validated with replacement.

### 6.4 Secure connection sequence and state machine

```mermaid
sequenceDiagram
  actor U as Operator
  participant A as App Core
  participant P as Profile Repository
  participant V as Security Provider
  participant M as MQTT Adapter
  participant B as Broker
  U->>A: Save & Connect(profileId, expectedRevision)
  A->>P: Validate and atomically commit profile
  P-->>A: Committed configuration snapshot
  A->>V: Resolve scoped trust and credentials
  V-->>A: Protected connection material
  A->>M: Start new generation using exact snapshot
  M->>B: TCP then TLS/WSS if configured
  B-->>M: Certificate and handshake
  M->>M: Verify path and service identity
  alt TLS required but verification fails
    M-->>A: Classified TLS failure; close
    A-->>U: Failed, no fallback
  else Verified TLS or explicitly configured plaintext
    M->>B: MQTT CONNECT
    B-->>M: CONNACK, reason, session/capabilities
    M-->>A: Generation-bound result
    A-->>U: Connected only on accepted CONNACK
  end
```

```mermaid
stateDiagram-v2
  [*] --> Disconnected
  Disconnected --> Connecting: explicit connect
  Connecting --> Connected: valid current CONNACK
  Connecting --> Failed: nonretryable or exhausted
  Connecting --> Reconnecting: transient error and retry enabled
  Connecting --> Disconnected: cancel and invalidate
  Connected --> Disconnecting: user stop
  Connected --> Reconnecting: recoverable loss
  Connected --> Failed: terminal error
  Reconnecting --> Connecting: current timer and new generation
  Reconnecting --> Disconnected: cancel or manual stop
  Disconnecting --> Disconnected: close or deadline
  Failed --> Connecting: explicit retry
  Failed --> Disconnected: reset
```

- Separate transport phase (DNS/TCP, TLS, WS upgrade) and MQTT phase (CONNECT/CONNACK). A physical socket is not a valid broker session. Reject canceled/revision-invalid success callbacks; close their sockets.
- Verify PKIX certification path with intended trust set, validity, acceptable algorithms and appropriate server-authentication identity; match configured DNS name or IP reference identity, not arbitrary certificate common name or DNS-discovered alias; SNI for applicable hostname. TLS 1.2/1.3 only proposed secure baseline, no obsolete TLS, no trust-all or ignore-certificate-error path, no TLS 1.3 early data for replay-sensitive publish.
- Use vetted TLS library for chain/identity; do not implement custom hostname verification. Revocation policy Q02: document platform support, network/privacy needs and soft/hard-failure behavior before claiming revocation assurance. Do not claim online verification where it is unavailable.
- Handle mTLS credentials using approved client identity provider; material scoped to attempt and protected buffers; best-effort zeroization subject to language/runtime limitations. Do not claim secrets never reside in trusted process memory.
- Retry transient network errors with bounded exponential delay + jitter and attempt deadline, reset only after stable session. Invalid CA/hostname/authentication/unsupported protocol are actionable terminal errors unless config changes; avoid retry storms and duplicate client takeover loops.
- Store desired connect intent separately from actual state. On manual disconnect set intent false and invalidate retries before closing; reconnect uses a new network generation. Preserve MQTT client state only with real session continuity (§7).

### 6.5 TLS error categories and acceptance

| Error | Behavior |
|---|---|
| CERT_PARSE_INVALID / WRONG_ROLE / KEY_MISMATCH | Reject import, retain prior reference |
| VAULT_UNAVAILABLE / PASSPHRASE_INVALID | Request secure input/session-only where approved; no plaintext persistence |
| TRUST_UNAVAILABLE / UNTRUSTED_CHAIN | Reject protected transport; provide CA selection/renewal guidance |
| CERT_EXPIRED / NOT_YET_VALID | Reject; show safe metadata and clock guidance |
| SERVER_IDENTITY_MISMATCH | Reject hostname/IP mismatch; no user-interface bypass |
| TLS_PROTOCOL_UNSUPPORTED / TLS_HANDSHAKE_FAILED | Fail with safe reason; no plaintext fallback |
| MQTT_AUTH_REJECTED / PROTOCOL_REJECTED | TLS may be verified but MQTT not connected |
| STALE_GENERATION / CANCELED | Close stale attempt; suppress obsolete UI state |

Test each transport × MQTT version × supported trust mode on supported OSes, including private CA, incorrect root, intermediate chain, hostname/IP mismatch, expired cert, mTLS missing/invalid identity, compatible PKCS#12, rotation, concurrent A/B distinct trust, inaccessible vault, plaintext endpoint and canceled handshake. Current support claims require passing compatibility tests.

## 7. MQTT Subscription and Publishing Lifecycle

### 7.1 Protocol session model

Maintain both the physical connection generation and the MQTT logical session epoch. MQTT 3.1.1 Clean Session and MQTT 5 Clean Start/Session Expiry differ; honor CONNACK Session Present. Packet identifier allocation, in-flight retransmission and QoS handshake belong to protocol adapter; choose libraries with documented session resumption and negotiated-feature APIs. Reset topic aliases each network connection (including resumed session), isolate inbound/outbound aliases and respect negotiated bounds. Capture resolved exact topic before observation.

If broker has session but required client-side session/in-flight state is missing, follow protocol recovery (e.g., reject incompatible continuation, explicitly establish fresh clean session after informing operator) rather than assume restored subscriptions or retransmit application intent. Persist protocol session state only when supported reliably by library and approved local policy; otherwise clear/renew session explicitly. Restart must not falsely restore live state.

Honor broker capability/property restrictions, including Maximum Packet Size, Receive Maximum (in-flight QoS 1/2), Maximum QoS, Retain Available, wildcard/shared subscription and subscription identifier support in MQTT 5. For MQTT 3.1.1 use protocol-compatible defaults and local bounds; do not fabricate MQTT 5 reason codes.

### 7.2 Topic validation

Single shared exact-name/filter validator for protocol-compatible contexts. Publish topic must be non-empty, valid MQTT UTF-8, within protocol byte length and local limits, no '+' or '#'. Preserve Unicode sequence, case, slash and empty levels; never trim, normalize or case-fold identity. Filter '+' occupies whole level; '#' occupies entire final level; special '$' matching semantics for first-level wildcards. Search matching uses same topic grammar without sending subscription command. Shared subscriptions are Q04; feature-gated until policy and broker capability tested.

### 7.3 Subscription service

- Desired state is persisted intent (profile, exact filter, revision, QoS/options); effective session state is acknowledged broker result per generation/session epoch.
- Compare desired and actual after connection/session negotiation. On fresh accepted session, subscribe desired filters once using current revisions; on consistent resumed session, reconcile additions/removals/options and uncertainty. Do not restore removed filters.
- Pending packet correlation maps packet ID to generation + batch + each filter revision; SUBACK results may differ by filter; actual granted QoS may be lower than requested. UNSUBACK semantics depend on protocol. Unknown acks logged safely, stale acks ignored or reconciled without overriding current intent.
- Duplicate identical request is no-op/coalesced for same current revision. Deliberate option/QoS update changes revision; overlapping filters remain allowed and may produce repeated observations.
- On connection loss mark outstanding ack uncertain; on reconnect reconcile desired state instead of treating prior UI status as authoritative. No deletion of history due to unsubscribe.

### 7.4 Publish operation model and sequence

```mermaid
sequenceDiagram
  actor U as Operator
  participant P as Publish Service
  participant C as Connection Manager
  participant M as MQTT Adapter
  participant B as Broker
  participant H as History/Operations
  U->>P: Publish(explicit profile, generation, topic, bytes, QoS)
  P->>C: Verify current target, negotiated limits
  P->>P: Freeze validated intent and reserve op ID
  P->>H: Persist intent/status if durable ledger enabled
  P->>M: Submit only to current generation
  M->>B: PUBLISH
  alt QoS 0
    M-->>P: Local accepted/sent status
  else QoS 1 or 2
    B-->>M: Protocol acknowledgement flow
    M-->>P: Matching outcome or negative reason
  end
  P->>H: Update outcome
  P-->>U: Status; unknown if ambiguous
  B-->>M: Independently subscribed inbound PUBLISH
  M-->>H: Separate observation ID
```

| State | Meaning |
|---|---|
| Draft / validated | Local data only; no network side effect |
| Reserved / accepted | Internal operation ID and budget; immutable target |
| Submitted | Protocol client accepted attempt; not proof broker received |
| Acknowledged / completed | QoS 1 positive PUBACK, or QoS 2 successful completion (PUBREC/PUBREL/PUBCOMP as applicable); inspect negative MQTT 5 reasons |
| Failed | Known local validation/permission/transport/broker rejection when determinable |
| Canceled before send | No network submission occurred; cannot claim cancellation after submission |
| Unknown | Connection/process loss, timeout or incomplete handshake may have delivered; explicit operator decision for new attempt |
| Observed receipt | Separate inbound observation; link only when defensible correlation exists, otherwise possible match |

- QoS 0 has no positive broker PUBLISH ack; record submission/sent status as observable by client only. QoS 1 may duplicate; QoS 2 protocol guarantees apply within MQTT exchange, not downstream business processing or across arbitrary app-level retries.
- Apply bounded publish queue, protocol in-flight/packet limits and current connection fences. No implicit offline publish queue in core. Retained zero-byte publish can remove retained broker message; require explicit preview/confirmation recommended. Validate MQTT 5 property multiplicity/length/type and negotiated capability; no 5.0 properties sent with 3.1.1.
- Replay creates draft with exact bytes and operator-reviewed destination/retain/expiry; no replay automatically from history or restart. Distinguish original properties from reusable properties. Protocol retransmission of existing compatible session is separate from app-level resubmission.
- If durable operation ledger enabled, record immutable intent before external send and outcome afterward. Crash after send before outcome = unknown; transaction cannot include external broker. At restart do not resend reserved/submitted/unknown operations automatically (only broker protocol's valid resumption). Accepted new sends have a new operation ID. If ledger unavailable, respect storage policy and do not claim persistence.

## 8. Ingestion, Topic Tree and Payload Processing

### 8.1 Receive data plane

```mermaid
flowchart LR
  A[Protocol adapter] --> B[Validate envelope and resolve alias]
  B --> C[Admission and sequence]
  C --> D[Bounded history lane]
  C --> E[Bounded topic projection]
  C --> F[Explicit live stream lane]
  C -. Later .-> R[Rule evaluation lane]
  D --> S[(Transactional history)]
  S --> Q[Search and snapshot export]
  E --> U[Coalesced paged UI]
  S --> P[On-demand parse worker]
  P --> U
  C --> X[Coverage and overload metrics]
```

1. Protocol stack validates framing/limits; copy or transfer immutable received bytes at callback boundary. Use actual topic alias mapping; reject invalid alias/frame per protocol; never create empty-name topic from missing alias.
2. Attach profile/generation/session context, stable observation ID, ingest order, UTC observation time, direction, QoS, retain/DUP and bounded protocol metadata. No synchronous parsing or filesystem writes in network callback.
3. Admission atomically reserves count/bytes for canonical buffer, with bounds per profile and global. Track observation versus admission versus each consumer. Stream and history decisions are distinct; a UI update does not prove persistence.
4. Fan-out immutable references, not unbounded copied payloads. Each sink has independent queue budgets and release accounting. Avoid leaked refcounts; evicted display pointer never retains all raw bytes.
5. History commits records and indexes/retention atomically; topic projection consumes observed facts and latest availability information. Search reflects retained data, not all broker traffic.
6. Live stream uses explicit scoped subscription to admission events; later rules only if enabled. Each consumer reports accepted, processed, skipped, failed and uncertain coverage.
7. Render latest topic deltas in batches; snapshot and gap markers for renderer reconnect/out-of-sequence UI.

MQTT acknowledgements are managed by adapter. Libraries may acknowledge before local persistence; hence QoS is not guaranteed durable capture. If later product requires acknowledging only after durable receipt, explicitly choose adapter support and crash/retry semantics, negotiate with broker, evaluate latency/storage constraints and obtain approval. For current architecture, measure app-local gaps and distinguish broker-observed/unknown messages from known drops; never estimate unseen packets as exact lost count.

### 8.2 Topic projection

Use per-profile radix/trie of exact slash-separated topic levels with flags for concrete observed topic and inferred ancestry. Empty segments are legitimate; placeholder labels only in view. Node key = profile + full exact topic (or internal immutable surrogate with uniqueness on exact bytes), not display label. Store aggregate descendants/counts, latest available observation reference, last-seen wall time, activity buckets and explicit coverage. Topic node may hold value and children. Bound total nodes, depth, labels, activity bins, cached message bytes and expansion page size; evict inactive unpinned projection metadata by explicit policy, preserve history availability and rehydrate from retained data on demand. Do not infer full broker inventory.

Update incrementally on observation; coalesce repeated display invalidations by node. Keep observed count distinct from retained count; after clear retain counters only if policy says observational totals, label scope. Latest observed metadata may reference evicted payload; show unavailable rather than wrong latest bytes. Pin metadata has finite budget and is separate from persistent message pin.

### 8.3 Payload pipeline and parser isolation

| Stage | Design |
|---|---|
| Original | Immutable bytes stored/transferred unmodified; raw HEX/Base64 lossless views |
| Detection | Bounded sniffing using protocol hints plus signatures/encoding; heuristic ambiguity shown; no parsing forced at receive |
| Decode | Explicit encoding; invalid bytes preserved and indicated, no silent replacement labeled original |
| Parse | On-demand restricted worker with per-format byte/depth/node/time caps; safe parser configuration |
| Structured view | JSON/XML/YAML/CSV and scalar/tree data projected to inert type-aware nodes, paged for large arrays/rows |
| Diff/schema | Bounded comparison and descriptive JSON schema inference/validation; never auto-modifies original; no external schema fetch |
| Cache | Key = messageId + mode + parser version + limits; bounded LRU-by-bytes, cancelled on stale view generation |
| Copy | Selected stable record/property and explicit representation; type-preserving JSON literal, raw text or lossless binary |

No eval, dynamic code generation, object constructors, JS/HTML execution, network/file schema resolution, XML external entity/DTD/XInclude access, unsafe YAML tags or unbounded aliases. Reject dangerous XML features even if input is well formed. Use validated data objects resistant to prototype pollution, duplicate key ambiguity and precision truncation; preserve numeric token/source where needed. Regex uses safe engine or enforced isolation/time budget. Strict JSONPath/query subset; no script expressions or remote refs. If parse error, budget breach or worker crash, report specific state and offer raw view; connection remains independent. Worker privilege restrictions enforced by OS/runtime; parser not permitted to access vault/export paths.

## 9. Local Data, Retention and Persistence Architecture

### 9.1 Store and encryption strategy

Proposed embedded SQLite-compatible relational transactional engine with full vetted database encryption implementation (e.g., compatible SQLCipher build if selected and verified). SQLite itself is not encrypted by default. Evaluate exact engine build, encryption feature, platform native binary/signing, licensing, migrations and security advisories before adoption. Local storage supports metadata, immutable payload BLOBs and query indexes. Do not use plaintext sidecar payload files or unencrypted FTS/temporary DB for sensitive data. Use an independently encrypted protected store for vault blobs if native secret-service item sizes require it.

- One storage writer owner, short batched transactions, bounded read connections and snapshot lifetime. Use WAL only if supported by chosen encrypted engine and local filesystem, with durable commit configuration and bounded checkpoint policy validated by fault tests. WAL is not unlimited queue or proof of encryption. Long readers delay checkpoints; cancel/limit reader lifetime and account WAL bytes.
- Use actual per-connection constraint enforcement (foreign keys), parameterized statements, strict type/range checks, uniqueness, CAS revisions and UTC/sequence sort keys. Scope all repository queries by profile or explicit authorized scope.
- Store payload bytes as BLOB with byte size and integrity metadata. Avoid serializing every BLOB to Base64 within storage. If later chunked blob store justified by measurements, require atomic metadata/manifest and crash-safe cleanup before adopting it.
- Vault-managed random per-data-store key; no static/default password, plaintext key in config, or custom cryptography. OS access control for all DB, WAL/journal, temp, backup and vault files; verify encryption coverage, including indexes and crash recovery. Key unavailable: lock persistent data and report; session-only volatile mode only with clear operator consent, no overwrite of inaccessible DB.
- Backups/migrations retain encryption and version; use engine-supported consistent backup, not copy a live DB file alone in WAL mode. Backup unlock/recovery/export policy Q03/Q11; no silent cloud sync. Treat key loss as real loss; no recovery promise without approved process.
- OS directory ownership and symlink/network-volume restrictions; lock data directory across instances. Permissions applied before writing secrets. Secure-erasure limits documented: logical delete does not guarantee physical sanitization on journaling/SSD storage.

### 9.2 Logical schema inventory

Physical schema, migrations, exact SQL types/DDL and table allocation belong to a dedicated schema design; the following aggregates define storage ownership and integrity, not a table-count constraint.

| Aggregate / logical record | Key/relations and invariants |
|---|---|
| profiles / config_versions | profileId PK; revision unique per profile, immutable committed config, deletion tombstone; endpoint/transport/protocol validated; no raw credentials |
| trust_material / client_identity | role-specific immutable reference + profileId + revision/fingerprint; metadata/validity; vault reference only for keys/passphrases; reference integrity |
| credential_refs | scoped secret ID, owner profile/role, lifecycle pending/active/retiring; no plaintext |
| desired_subscriptions / presets | profile + exact filter + revision or preset ID; desired vs effective runtime status separate |
| connection/session metadata | profile + generation/sessionEpoch; actual status runtime-authoritative, historical records never boot as live |
| message_observations | messageId PK, profile, generation/session, unique local sequence, exact topic, raw BLOB, observedAt, direction, QoS, retain, protocol metadata, bytes; no payload mutation |
| publish_operations | operationId PK, immutable target and intent bytes/ref, status/version, correlation; separate from received observation |
| topics / topic_pins | profile + exact topic unique; inferred vs concrete, optional latest record reference; counters labeled by coverage; topic pins bounded |
| message_pins | pinId, messageId, owner profile; independent quota and lifecycle; raw bytes cannot disappear while pinned unless explicit clear |
| retention_policies / usage | scoped count/byte/age caps, pin budget, transactional usage counters; consistency audit |
| query_presets / derived_index | scoped query grammar/version; index updates atomic with retained records; no dangling plaintext index |
| workspaces / settings | stable IDs, version, allowed references, user preferences/drafts policy |
| export_operations / segments | stream/export ID, scope, format version, protected destination/checkpoint metadata, counters, status; no raw external file handle persisted |
| diagnostic_records / recovery markers | bounded safe logs, operation IDs, checkpoint/migration result, gaps; no raw secrets |
| later queues/rules/jobs/outbox | distinct logical ownership, IDs/revisions/claim state; approved durable policy required before migration |

All dependent records must reference correct profile. Composite FK or invariant-checked relation prevents a message from profile A being pinned/linked as B. Uniqueness compares exact MQTT strings (binary/exact collation, validate encoding); not case-insensitive display names. Sequence and wall-clock timestamps are distinct. Candidate indexes: (profileId, sequence), (profileId, exactTopic, sequence), (profileId, observedAt, sequence), (profileId, direction/QoS, sequence), owner/revision keys and retention candidates. Add text index only after verifying encrypted index coverage, semantics and storage budget.

### 9.3 Transaction boundaries and retention

| Operation | Atomic scope |
|---|---|
| Profile save | Validate revision/CAS, write config and references, update version; connect only after commit |
| History batch | Insert exact record(s), maintain index/counters/topic persistence as applicable, evict required ordinary history, update coverage in same transaction |
| Pin / unpin | Verify scoped record available, check pin bytes/count, establish/remove retention protection and counters atomically |
| Clear history | Scoped clear intent and generation/cutoff; delete ordinary or approved inclusive data plus indexes/counters atomically in bounded batches; UI shows in-progress and coverage |
| Profile deletion | CAS tombstone and disable new work; invalidate lifecycle, complete approved dependent deletion/reassignment workflows; retire vault refs after no consumers |
| Settings migration | Versioned migration transaction and protected backup, schema validation; failure rolls back or restores consistent prior image |
| Later route/job ledger | Durable intent and outcome transition with operation idempotency; external effects are separate and uncertain after crash |

Implement per-topic count/bytes, per-profile if configured and global ordinary count/bytes/age; pin budget independent. Indices/logs/temp/WAL/backup count toward physical disk reserve. Choose deterministic oldest unpinned ordinary sequence for eviction after per-topic enforcement then globally. Pinning a record protects its bytes, but ordinary membership can expire separately; pinned data not an unlimited exception. Eviction, clear, index, reference and quota changes are atomic with bounded writer batches. For clear, define linearization point (writer sequence watermark); messages admitted after it are new history. Prevent stale loaders/caches from resurrecting deleted data; invalidate read model generation.

If per-topic limit 50 and 60 observations without tighter byte/age/global caps, latest 50 ordinary records retained. If larger limits exceeded, report reason/coverage. Storage errors fail transaction; no partial record/index visibility. Retention janitor rechecks usage after crash; use bounded work to avoid writer lock starvation. Reserve physical free space for journal/checkpoint/migration; stop durable admission before exhaustion; do not call unbounded vacuum on ingest path.

### 9.4 Data lifecycle and recovery

Bootstrap: obtain instance ownership → unlock approved vault → open protected store → verify schema/version → recover/check consistency → migrate only supported version → restore metadata/index and bounded topic cache → mark historical state as non-live → enable commands. Corrupt/incompatible DB remains preserved/quarantined; do not overwrite with empty one. Use repair/export only via explicit operator-approved path. Startup incomplete-operation recovery: mark unknown sends, incomplete streams and pending credential references; safely reconcile staged operations. Historical connected flags are display evidence only. Memory-only mode has separate bounded ring/history store and clear status; data not promised after exit. Do not silently transition to memory-only after durable error.


## 10. Search, Copying and File Export Architecture

### 10.1 Query contract and execution

- Logical QuerySpec: grammarVersion, explicit allowed profile IDs, topic filter, payload mode/condition, dates/timezone conversion, QoS, direction, sort, page size and cursor. Validate against approved grammar; default AND across categories recommended, explicit OR AST if supported. Preserve case and MQTT filter rules. Use UTC half-open date intervals [start,end) internally, show user timezone. Text/regex/JSON conditions clearly state decoding and type semantics.
- Compile validated AST to parameterized predicates, never string-interpolated SQL. Push exact scope/time/metadata predicates first; use suitable indexes and bounded prefix candidate sets where mathematically correct, then exact MQTT matcher. JSON/path/regex evaluation may require residual scan with bounded time/bytes and worker isolation; no unbounded regex or executable expression.
- Use stable keyset pagination (e.g., observation sequence + ID) rather than shifting OFFSET for live data; bind cursor to scope/query revision and snapshot watermark. A high watermark alone is not a snapshot against deletion. Use bounded read transaction or explicit materialized ID manifest within quota, or report records that vanished before retrieval. If result expired/evicted, show refresh, not wrong substitute. Query completion distinguishes full match set from partial candidate scan/timeout.
- Cancel superseded query generation and release readers. Search history and live retained memory through the same filter contract and clearly identify coverage; cross-profile search only explicit selection. Saved queries persist configuration, not raw result cache; sensitive query text encrypted. Highlight matches in inert text with bounded segments, no injected markup.
- Numeric compare uses typed/lossless semantics; invalid or ambiguous parse produces nonmatch/error status per approved grammar. Index regeneration/version change must not silently change result coverage.

### 10.2 Copy and extraction

CopyService takes a scoped message/branch selector, stable message IDs or snapshot, mode (topic, original text, formatted, JSON literal, key/path, decoded bytes representation, branch bundle) and size budget. Resolve exact selected source at preparation and return preview token tied to hash/version; subsequent clipboard operation uses prepared content or reports stale/evicted record. No current-message race. Access mediated via OS clipboard API. Raw binary to text clipboard uses lossless HEX/Base64; exact byte file export available. Structured branch export includes profile identity, topic path, payload type/encoding, coverage and relevant metadata. Clipboard is an intentional data disclosure and unavailable/oversize errors are visible.

### 10.3 Snapshot export

```mermaid
sequenceDiagram
  actor U as Operator
  participant X as Export Coordinator
  participant Q as Query/Snapshot
  participant F as OS File Adapter
  participant W as Writer
  U->>X: Prepare export(scope, filters, format)
  X->>Q: Bounded consistent snapshot or manifest
  Q-->>X: Coverage and bounded plan
  X-->>U: Preview format, transforms, count/size
  U->>F: Select destination and confirm overwrite
  F-->>X: Scoped handle
  X->>W: Start immutable export plan
  loop bounded pages
    Q-->>W: Exact selected records
    W->>W: Encode and write temporary file
  end
  W->>W: Flush, verify completeness, close
  W->>F: Safe same-filesystem commit/replace
  W-->>U: Complete or explicit partial/error
```

- Prepare scoped plan and confirm path, schema version, lossless vs transformed representation, overwrite and estimated count/size. Do not claim exact count if budgeted query incomplete.
- Snapshot read has bounded lifetime to avoid WAL expansion. For large export, use manifest within quota or chunked acquisition with documented unavailable-record reporting; no silent changes to included set after clear/eviction. Reserve budget for protected snapshot spool if approved. Explicit partial result if record inaccessible.
- Create exclusive temporary file in authorized destination directory using safe handle and same filesystem; no symlink/reparse traversal or unsafe overwrite. Validate destination and ancestry with OS-safe primitives, avoid check-then-open races; path only from trusted selection, no shell. Flush according to durability contract, close, atomically rename/replace where supported and verify. Where filesystem cannot supply guarantee, report limitation rather than claim atomic commit; use new destination or explicit policy.
- On failure/cancel, preserve existing destination; mark/delete temporary artifact per recovery policy; never present incomplete output as final complete JSON. OS permission denial, locked file, disk-full, target removal and concurrent writer conflicts receive classified errors.

### 10.4 Live streaming and rotation

Per stream, immutable source scope/filter/encoding and authorized destination. Subscribe after successful start; mark start watermark and coverage. Independent bounded writer queue, per-record encoding and write accounting. NDJSON: one complete object per newline, escape embedded newlines; retain bytes through explicit base64/hex encoding and metadata. For JSON document export, close complete document once; do not append independent JSON objects as a valid array without framing. CSV: proper quoting/encoding, explicit safe-spreadsheet transformation for formula-like cells (including dangerous leading whitespace/control chars), label transformed vs lossless export. Raw: exact single payload; for multiple messages use approved framed/multi-file contract preserving scope, not ambiguous concatenation.

State: Preparing → Running → Stopping → Completed; Error/Interrupted/Partial terminal with explicit recovery action. Rotation before losing record boundary; oversized single record follows documented reject/own-segment policy and counts. Exclusive writer lease per canonical destination; OS handle and file identity checked at recovery. Store segment, last validated record boundary/offset, durable flush checkpoint, counts and checksum/manifest as appropriate. Write complete line/record, flush per policy, persist checkpoint after durable file flush. File and database cannot atomically commit together: crash between flush and metadata checkpoint may cause ambiguity. On restart inspect last valid complete record and matching identity, compare checkpoint, recover to new file by default or explicit verified append; never truncate unrelated file. Record duplicate/uncertain range; no exactly-once streaming claim.

Stop stops admissions, drains bounded accepted writes to deadline, closes file and reports written/dropped/partial counts. If writer overloaded, prefer stop affected stream with explicit gap/error rather than stall MQTT control path or drop unnoticed. Checkpoint and rotation metadata encrypted; exported files are operator-authorized disclosure outside internal encryption, no encryption promise unless user selected approved encrypted output format.

## 11. Workspaces and Desktop Lifecycle

- Workspace is logical configuration referencing stable profile/pin/preset IDs, filters, theme, shortcuts and view state. It is not a connected session, OS account or authorization role. Save with schema/version and CAS/debounce bounded writes. Draft policy preserves user edit on topic switch, never overwrites without confirmation; drafts containing payloads protected as sensitive.
- Profile import validates entire versioned document with size/depth bounds and strict schema. Never accept imported vault handles as credentials, executable configuration, arbitrary filesystem paths or trust without explicit consent. Preview names/collisions, allocate new stable IDs by default; explicit update uses expected revision. Default export excludes secrets/client private keys/passphrases, protected URIs and certificate material unless explicitly authorized non-secret trust export policy. Do not send profile to network.
- On startup restore preferences and non-live views, validate references; mark missing profiles/trust/keys and request re-selection. Reconnect on start only opt-in approved policy, never auto-publish drafts, and never restore old connected state. Reconcile desired subscriptions using §7.
- OS suspend/resume, IP/network change and time changes: expire attempt timers and check real transport/keepalive; fence stale generation and reconnect via policy. Use monotonic clock for intervals/timeouts; UTC clock for observation and schedules, record clock uncertainty.
- Graceful shutdown: disable new commands → stop stream admissions and later job claims → cancel query/parser work → bounded stream flush/close → close MQTT connections with appropriate DISCONNECT and preserve approved session intent → commit configuration/history/checkpoints → release vault material and instance lock. Deadline overrun records unknown/incomplete outcomes for restart. Crash recovery is distinct; never assume orderly flush.
- Desktop commands bind to typed gateway, keyboard conflict validation, accessible labels and status not color-only. File picker and clipboard adapter degrade gracefully. Multi-window state synchronized by revision/snapshot; one authoritative owner.
- Ship integrity-verified, OS-appropriate installers; no privilege escalation for normal run; signed updates only if approved updater, authenticated release metadata and rollback-safe migration plan; no silent data removal or TLS weakening.

## 12. Security Architecture and Threat Model

### 12.1 Data classification and least privilege

| Class | Examples | Controls |
|---|---|---|
| Secret | Passwords, private keys, passphrases, protected URI fields, database keys | Scoped OS vault or authenticated encrypted blob; session-only fallback only by explicit consent; absent renderer/default export/logs |
| Sensitive operational data | Message payloads, topics, search filters, client IDs, broker endpoints, drafts and history | Protected local DB and indexes; user-scoped ACL, scoped paged reads; no external telemetry by default; explicit copy/export |
| Trust material | CA and client public cert metadata | Integrity-protected role/version; profile scope; controlled import and replacement, no implicit OS trust change |
| Non-sensitive settings | Theme, display options | Versioned transactional store; still validate untrusted import |
| Diagnostics | Error code, opaque correlation ID, counters | Redacted allowlist, finite retention; preview before user export |

Remote brokers enforce their own ACL/authentication. Local access belongs to OS user within UniMQ; no invented multi-tenant RBAC. Untrusted renderer cannot bypass MQTT authorization, open arbitrary files or request unrestricted vault data. Other compromised software with same OS privileges, root/admin-level compromise or a malicious authorized broker cannot be fully prevented by a desktop app. TLS protects transport; broker may see payloads. Local encryption does not protect unlocked data from compromised privileged process. No claim of E2EE or physical secure deletion.

### 12.2 Threat model (STRIDE-oriented)

| Threat | Boundary | Mitigation / verification |
|---|---|---|
| Broker impersonation / MITM | External network | Verified TLS path and DNS/IP identity, explicit trust; test private/untrusted root and mismatch |
| Trust anchor substitution | Import/vault/profile | Bounded validated file content, user fingerprint confirmation, immutable revision, protected storage, CAS and scoped rotation |
| Credential leak through IPC/log/export | UI/core/vault | Password entry write-only broker auth capability, minimal retrieval, no raw key read, redacted allowlisted diagnostics, secret scanning tests |
| Renderer compromise / XSS | Payload/topic/UI | Inert render, sandbox, context isolation, restricted CSP/equivalent, origin/sender validation, no unrestricted IPC |
| Malicious XML/YAML/JSON/CSV/regex | Data/parser | Safe parsers, no XXE/external refs/scripts, limits, restricted worker, cancel/terminate; malicious fixtures |
| Unauthorized publish / confused deputy | Capability gateway | Explicit profile+generation+immutable target, validated commands, broker ACL, no retargeting; race tests |
| Path traversal / symlink / overwrite | File import/export | Dialog-scoped handles and safe OS open, role validation, no shell, collision checks, safe temporary sibling and commit |
| SQL injection / cross-scope access | Search/store | Parameterized repository, typed AST, profile-bound cursor/queries, relational ownership checks |
| Disk/CPU/memory exhaustion | Ingress, tree, parsing, storage/export | Count/byte/time budgets, fair admission, worker limits, visible overload, free-space reserve |
| Tampered/corrupt persisted config | Local data | Versioned strict schemas, encryption integrity where provided, OS ACL, transactional recovery, no auto-connect/send from untrusted import |
| Replay/duplicate external effects | MQTT publish/jobs/rules | Intent IDs, generation fencing, protocol-aware status, no blind app retry; later durable claim/outcome policies |
| Supply chain / malicious package | Release/dependencies | Lockfiles, SBOM, vulnerability/license checks, trusted dependencies, signing, verified channel, patch cadence |
| Embedded broker exposure | Later network listener | Disabled by default, loopback baseline, remote exposure requires TLS/auth/ACL and approved policy; resource limits |

### 12.3 Security control checklist

- Vault adapter must never silently select insecure key-store backend; detect actual availability. If OS secret service locked/unavailable, session-only connection possible after deliberate choice, persistent vault stays locked. For large client keys, use vetted envelope encryption with random content key protected by OS vault; scope authenticated associated data to profile/role/version. Manage key rotation and recovery without exposing plaintext key.
- Validate all data at trust boundaries (IPC, protocol adapter, import, query AST, file destination, serialized DB migration). Reject invalid sizes before allocation where possible. Prefer established validators/crypto libraries.
- Restrict renderer network permissions; broker I/O only through core. No remote content, arbitrary shell launch, unvalidated external URL opener or arbitrary preload native methods. In Electron-style implementation restrict navigation, new-window, permission requests, IPC sender and CSP; review actual packaged configuration, not dev flags.
- Secrets never in plain environment variables, query string, command line, crash dump attachments or exception text by default. Memory handling best-effort; minimize copies, disable unnecessary sensitive crash reporting. Redact potentially sensitive endpoint/topic/path. TTL/limits on diagnostic logs.
- Maintain secure defaults for new profiles (TLS/WSS advised), explicitly warn plaintext transport, verify server identity, no obsolete protocol or trust bypass. Use tested TLS library. Custom CA trust is local to one profile, never global.
- Security tests include malformed MQTT frames via controlled fixtures, malicious data, certificate formats/passphrases, renderer IPC abuse, stale IDs, untrusted JSON profile import, unauthorized path accesses, secret leakage, physical encrypted-store artifacts and package integrity. Document residual risks and remediation.

## 13. Resilience, Performance and Capacity

### 13.1 Capacity controls and provisional budgets

PRD Q05/Q06/Q07/Q08/Q10/Q12 does not approve numerical limits. The following is an **illustrative engineering baseline proposed for benchmark**, not contractual capacity or hardcoded business limits. Measure actual supported hardware/brokers and adjust. Distinguish application packet limits from protocol limits; advertise MQTT 5 Maximum Packet Size and Receive Maximum consistently with adapter capabilities. MQTT 3.1.1 oversize handling requires protocol-safe receive/close behavior, not arbitrary packet splitting.

| Control | Starting benchmark/config suggestion | Why / overload response |
|---|---|---|
| Simultaneous live profiles | Test 10 across TLS/WSS/TCP/WS; admission max configurable within validated safety range | Reject further connect with capacity reason; isolate noisy broker |
| Typical load test | 1,000 messages/s aggregate × 1 KiB for 30 min, varying QoS; 5,000/s 10s burst | Measure receive/admit/persist/export/drop counters; target no local loss within approved workload only |
| Packet/body budget | Example max application payload 4 MiB; packet bound includes metadata/framing, protocol limits honored | Reject/disconnect as protocol permits; raw large supported payload policy reviewed |
| Ingress buffers | Example 32 MiB/profile, 128 MiB global plus explicit count cap; reserved control capacity | When full, account decline, safely apply adapter flow control/connection stop |
| Pending publishes | Example 128 operations/profile plus byte quota and MQTT negotiated receive limits | Backpressure before submission; no hidden offline queue |
| History | Example 50 ordinary records/topic, 100,000 global, 512 MiB payload budget, 7 day age; configurable; most restrictive wins | Deterministic eviction and coverage; actual physical DB quota separately enforced |
| Pins | Example independent 100 MiB and count limit | Reject new pin if quota reached, retain existing |
| Topic tree | Example 50,000 cached concrete nodes plus bounded ancestors and labels, paged | Evict inactive unpinned projections with coverage, retain lookup via history |
| Parse | Example structured parse max 2 MiB, depth 128, node limit 100k, 2s deadline; raw/lossless alternative | Timeout/cancel or worker terminate; ingestion unaffected |
| UI | Batch deltas ~50–100 ms, virtualized/paged rows; p95 topic select/filter interaction target <200 ms under benchmark | Coalesce UI only, refresh if gap |
| Search | Page <=200; query budget e.g. 5s interactive; long export separate job | Return partial/timeout explicitly, cancel stale query |
| Stream writer | Per-stream queue e.g. 16 MiB plus count cap; global file/bytes budgets, rotate configurable | Stop/error affected stream under overload, account pending/failed |
| Logs | Example 50 MiB bounded local safe diagnostics with age cap | Rotate; preserve current health counters and report log loss |
| Reconnect | Example 1s initial, 60s cap with jitter, bounded attempt deadline; retry count policy configurable | No storm, terminal on invalid TLS/auth; cancel manual stop |
| Shutdown | Proposed bounded 10s grace deadline, configurable/OS constraints | Report incomplete operations on next start |

Memory budgeting includes canonical payloads, transport/client buffers, projection caches, parser copies, writer batches, IPC serialization and UI pages. Quotas are independent and aggregate; a nominal 128 MiB ingress budget is not total RSS. Benchmark target machine profiles (OS, CPU/RAM/disk, adapter, encryption, brokers, payload mix), p95/p99 response latency, process RSS/CPU, DB+WAL/temp including indexes, queue utilization, actual MQTT inflight and local gaps. History may evict records as designed rather than retain all generated workload; tests calculate expected eviction. Prove stable bounded memory/disk on prolonged load, and document supported envelope. Do not claim throughput results until measured.

### 13.2 Backpressure policy

| Layer | Control / fallback |
|---|---|
| Network | Prefer documented adapter receive flow control; MQTT 5 Receive Maximum limits QoS 1/2 outstanding packets only, not QoS 0. Preserve control/keepalive processing. For overload outside safe bound, disconnect affected session gracefully if feasible and report possible loss; do not stall ACK/control indefinitely |
| Ingress | Reserve bytes/count before accepting, fair scheduling across profiles. Record known dropped/admission-declined counts; unknown network loss remains unknown |
| History | Batch small commits; oldest ordinary retention eviction within policy; if durable writes unavailable stop persistence lane and show gaps, operator decides bounded volatile alternative |
| Topic/UI | Coalesce presentation deltas, virtualize and snapshot resync; history never inferred from UI animation |
| Parse/query | Rate limit and cancel stale work; timeout, worker restart, return raw view; prevent writer starvation |
| Export | Independent bounded lane, stop/error or approved backpressure policy; never block protocol control path |
| Later rules/jobs | Per-rule fan-out/claim limits, queue capacity and circuit breaker; no infinite recursion, no hidden retry |

Admission outcomes and counters are part of data integrity: observed, admitted, persisted, intentionally evicted, rejected, exported, skipped, failed and pending tracked by scope and time. A message may be persisted but missed by a failing stream; distinguish per-consumer coverage. If application crashes, last counters may not cover all network events; record uncertainty, not invented exact count.

### 13.3 Failure and recovery matrix

| Failure | Immediate state | Recovery / correctness |
|---|---|---|
| DNS/TCP/WS timeout | Connecting failed/reconnecting | Deadline, cancel, bounded retry; preserve target |
| TLS invalid chain/identity | Failed security | Close, no plaintext downgrade; user changes trust/config |
| Broker auth or takeover | Failed/terminal or classified recoverable | No endless authentication retries; distinct client IDs, explicit new attempt |
| Connection drops mid-subscribe | Filter uncertain | Reconcile desired and actual session on valid reconnect |
| Publish disconnect after submit | Unknown or known negative if documented | Preserve operation status; no blind new send; protocol retransmission only for valid session |
| Out-of-order callback | Stale generation ignored | Close orphan socket, no state mutation |
| Parse/query crash | Task fails | Terminate worker, raw view, bounded restart; MQTT remains independent |
| Disk full/DB busy | Persistence degraded | Roll back incomplete transaction, bounded busy retry and reserve, visible coverage; do not silently downgrade |
| DB corrupt/key inaccessible | Store locked/recovery mode | Preserve source, protected backup/recovery decision, no auto recreation |
| Export write crash | Partial/interrupted | Validated complete record boundary, explicit recovery, no exactly-once promise |
| Renderer crash | Core remains if safe | Recreate UI, fresh snapshots, no duplicate sends from lost response |
| App/core crash | State unknown where external effect possible | Recover transactional state and checkpoints, stale connected state false |
| Vault/OS permissions lost | Secure failure | Session-only only after explicit consent; preserve encrypted data |
| Sleep/resume/time jump | Reassess network/session | Monotonic timeouts, fenced reconnect; jobs later handle approved clock policy |
| Corrupt import/migration | Rejected/rollback | Preserve previous settings/store, safe explanation |

### 13.4 Reliability objectives

Core offline-first use does not imply offline publishing, cloud sync, HA/failover or guaranteed broker availability. Process crash, broker outage and OS failure boundaries are explicit. Define proposed recovery point/time targets separately for committed config/history, in-memory history, streams and later durable jobs; test against actual commit/flush behavior. Recovery of a broker message never received by UniMQ is outside local control. Prioritize secure fail-closed behavior over availability when key/cert verification unavailable.

## 14. Observability and Operations

### 14.1 Metrics and status

| Metric | Meaning |
|---|---|
| connection_state, transport_verified, reconnect_attempts | Current per-profile generation, actual TLS/MQTT state and retry counts |
| inbound_observed, admitted, declined | Valid callback observations, accepted app work, known admission loss |
| outbound_submitted, ack_positive, ack_negative, unknown | Publish operation outcomes by QoS; not subscriber success |
| history_committed, evicted, write_failures | Durable records, intentional retention changes and failures |
| ingress_queue_bytes/count, worker_busy, parse_timeout | Resource pressure by consumer/profile |
| search_duration, result_coverage, cancel_count | Query responsiveness and completeness |
| export_written, pending, skipped, failed, checkpoint | File progress vs durable checkpoint; segment status |
| store_bytes, WAL/temp_bytes, free_space, pin_bytes | Physical/local capacity, warnings and budget state |
| cert_validity / trust_revision | Non-secret certificate expiration and active trust version |

Use monotonic measurements for durations/rates, UTC timestamps for events; label sampling intervals and cumulative vs window counts. Counters reset policy shown after restart. Bound cardinality (per profile, category and aggregate; no unbounded topic labels). UI receives compact deltas; full local safe diagnostic view is paged.

### 14.2 Error model, logging and runbooks

Categorize errors VALIDATION, SECURITY, NETWORK, PROTOCOL, STORAGE, CAPACITY, CONFLICT, CANCELED, UNKNOWN_OUTCOME, PLATFORM. Every operator action has safe reason, retryability, operation ID, next step and scoped state; no raw exception returned to renderer. Structured logs include timestamp, severity, category, opaque ID, event kind, safe reason, duration/count; topic/payload/credentials excluded by default. Rate-limit repetitive reconnect errors; log rotation with finite budget. Local operator notification for trust issue, disk full, unknown publish, clear/export failure, overload and incomplete startup recovery. No external logs, analytics or notifications without explicit approval.

Runbook: (1) trust issue → inspect certificate metadata/revision and endpoint identity, import correct CA, reconnect; (2) client takeover → inspect profile and client ID conflicts, stop duplicate; (3) disk full → stop stream, inspect quota/free space, clear approved history or choose new file, recover; (4) unknown publish → inspect status and independent receipt; deliberate resend only after user review; (5) key unavailable → unlock key store, preserve encrypted DB; (6) corrupt store → preserve/quarantine, use approved protected recovery; (7) overload → inspect per-lane queue metrics, reduce subscribed traffic/retention/streams and recover. Diagnostics export preview and redact before file selection.

## 15. Future Embedded Broker, Queues, Rules and Scheduler

These are gated extensions; current distribution does not start a broker listener or background scheduler by default. Do not build out unused infrastructure before requirements are approved.

```mermaid
flowchart LR
  O[Operator] --> G[Core capability gateway]
  G -. Lifecycle .-> B[Isolated local broker runtime]
  E[External MQTT clients] <-->|Approved listener auth TLS ACL| B
  B <-->|Standard MQTT session| N[Connection manager]
  N --> I[Ingress]
  I --> R[Bounded rule evaluator]
  R --> Q[(Local transactional queue)]
  G --> J[(Job repository)]
  J --> SC[Bounded scheduler claim]
  SC --> P[Existing publish service]
  P --> N
  R --> L[Outcome ledger]
  SC --> L
```

### 15.1 Embedded broker (F14)

Use vetted MQTT broker runtime/module behind lifecycle adapter; preferably separate supervised process or equivalent robust isolation for listener/network surfaces. Start/stop explicit, default loopback-only recommendation, no unapproved anonymous remote listener. Validate binding/port conflicts and resource limits; separate server TLS identity/key and client trust policy from UniMQ outbound profiles. Non-loopback requires approved authentication, ACL, client/session/retain durability, certificate issuance/rotation and network risk review. External clients use standard protocol; monitoring via defined local metrics/events, not privileged arbitrary remote management. UniMQ can connect through its regular client manager—no duplicate client path. Stop closes listeners, drains according to broker policy, accounts interrupted sessions. Do not advertise server protocol/retained durability before verified library support.

### 15.2 Queue module (F15)

Local transactional data ownership: queue definition, entry ID, source observation immutable bytes/ref, enqueue attempt/action ID, timestamps, optional claim/lease/version/status after approved consumer model. Bounded queue count/bytes and global storage. Atomic enqueue + route outcome if same durable transaction; unique action key prevents duplicate enqueue for same defined evaluation attempt only, not dedup of legitimate observations. If reference to history, retain protected payload independently or copy/reference-count in transaction so retention cannot invalidate queued data. Full queue returns explicit failure/approved policy; never invisible drop or unbounded backlog. FIFO, durable/non-durable mode, leases, retry, TTL, ack, DLQ, purge and consumer API are Q14; no claims until decided. External RabbitMQ/Kafka/Redis not required by PRD.

### 15.3 Conditional rules (F16)

Version rules atomically with source profile/filter, bounded predicate AST and target queue. Rules receive immutable admitted observation and captured enabled rule revisions. Evaluate with shared safe validator and bounded parser; no arbitrary JavaScript, shell or network calls. Record match/nonmatch/error and route attempt. Apply configured limits on rules/profile, evaluation budget, fan-out/action rate, queue quota and recursion. Disabled rule cannot admit new action, resolve already claimed work per approved policy. Queue enqueue is only confirmed action. Later action types require new capability policy, not unrestricted plugin. If durability accepted, use local outbox/inbox with versioned action key and bounded replay; do not introduce distributed exactly-once claims.

### 15.4 Scheduler (F17)

Job record holds immutable target profile, approved revision policy, due UTC instant/timezone, bytes/properties, schedule revision, occurrence ID and state. Proposed state Pending → Claimed → Submitted → Completed/Failed/Unknown; Canceled only before irreversible submission. Transactional compare-and-set claim / unique occurrence ID and bounded lease; single core owner, avoid concurrent execution even after restart. Validate connection generation and current approved target at execution; call existing PublishService, never parallel implementation or current UI selection. External send and durable completion cannot be atomic: crash after submit is unknown, no blind retry. Future recurrence/timezone/DST, offline/missed execution, retry limits, job expiry, cancellation race and process-offline behavior Q15. No always-on background daemon confirmed; waking machine/process not promised.

## 16. Delivery, Testing and Release Gates

### 16.1 Incremental implementation strategy

| Phase | Implement and verify before moving forward |
|---|---|
| 0 Discovery and secure foundation | Inspect actual repository and current features; map adapter/runtime compatibility; approve ADR/security baseline, data-store/key handling, threat model, IPC contract; establish tests and CI |
| 1 Critical MQTT | Profile identity/revision, TLS/CA import/mTLS, connection generation, session/QoS, subscriptions, topic discovery, safe inspect/copy and real publishing; complete E2E-01, E2E-09/S01/S02/S03/S07 |
| 2 Core reliability | Transactional history/retention/pins, encryption and restoration, query, file streaming/export, monitoring, desktop accessibility and packages; E2E-05/06/07/08/S04/S05/S06/S08 |
| 3 Later services | Embedded broker security policy, queue + rule outcome model, then scheduler after Q13–Q15 approved; E2E-02/03/04 |
| 4 Operational hardening | Security review/compatibility bench, defect remediation, dependency/OS qualification, recovery/upgrade and release readiness |

Phases are delivery order, not dates or proof implemented. The core release includes all confirmed P0/P1 features; confirmed diff/schema/format functionality may not be silently deferred under "enhancement".

### 16.2 Verification matrix

| Layer | Required test cases |
|---|---|
| Unit | UTF-8 exact topic/filter wildcard incl empty/$ levels, config revisions/CAS, generation/stale ack, QoS state transitions, filter reconciliation, parser budgets, retention 50-of-60, query types and limits, export serialization |
| Contract | IPC schema/sender/bounds, secret refs scope, adapter event version, query cursor and snapshot, worker capabilities, file-handle leases |
| Database | Transactions/crash rollback, insert/evict/clear/pin concurrency, scoped keys/FKs, index consistency, locked vault, encrypted DB/WAL/temp/backup, disk full, migration/rollback |
| Protocol integration | Actual MQTT 3.1.1/5.0 brokers, TCP/TLS/WS/WSS, session present/clean, retained, aliases, negotiated limits, individual ACK/rejection and QoS lifecycle |
| Security | Public/private-CA import, wrong root/host/IP, expiry, PKCS#12, mTLS key mismatch, cert rotation; no downgrade; malicious input/IPC/path traversal, redaction, key/data artifacts, package signing |
| Fault injection | Late callbacks, disconnect before SUBACK/PUBACK/PUBCOMP, broker takeover, vault locked, blocked writer, disk full/corrupt store, worker timeout, partial export, abrupt process exit |
| Performance | Approved sustained/burst load, many profiles/topics, deep/large payloads, export+search+receive concurrently, queues and physical disk bounds, p95/p99 UI and reconnect |
| E2E | All 9 PRD workflows (future ones gated) and PRD E2E-S01 through S08 using independent MQTT clients to verify observed receipt |
| Platform | Approved Windows/macOS/Linux and CPU matrix, install/update/rollback, file dialog, clipboard, key store, trust store, sleep/resume, accessibility, OS permissions |
| Later features | Disabled listener by default, unauthorized remote access, full queue/duplicate claim, rule version changes, cancellations and unknown scheduler effects |

Implement reproducible controlled test environment with disposable CA chains and certificates, broker/client fixtures, temporary protected DBs and fault shims. Never use production secrets; no extensive mocks as proof of real MQTT functionality. Record test IDs linked to PRD and ADR, supported runtime versions, environment, benchmark units and actual results. Resolve vulnerabilities and correctness blockers before release.

### 16.3 CI/CD and quality gates

- Enforce format/lint/type checks, unit and contract tests, broker integration tests, platform build/smoke tests; run fault and load suites on designated environments.
- Lock dependency versions, generate SBOM and license list, scan known vulnerabilities and secrets, review upgrades. Pin supported runtime/crypto/MQTT/storage library versions at release after security audit; no hardcoded secrets, no insecure dev flags in package.
- Build signed integrity-verified installers, provenance/checksums, protected signing keys and release review. If update mechanism approved, validate signatures and migration compatibility, prevent unsafe downgrade; define rollback only if old version can safely read store or restore protected backup.
- Validate actual TLS/WSS transport behavior and certificate formats on each platform, vault availability/fallback, exact MQTT capabilities and encrypted sidecars. No release based solely on documentation.
- Run data integrity and recovery gates, UI accessibility, retention physical disk bounds, no cross-profile leaks, no secret logs, no false publish/export success.
- Approve capacity/OS matrices, ADRs, Q01–Q12 applicable core decisions, remaining risks and acceptance evidence. Future services remain off until their gates pass. Security review and independent testing needed before production-ready declaration.

## 17. PRD Traceability and Decision Register

### 17.1 Feature traceability

| PRD | Architecture owners and relevant sections | Release evidence |
|---|---|---|
| F01 | Profile / Connection Manager / MQTT Adapter; §§4–7 | E2E-01, E2E-09, S02/S07; Save & Connect A/B regression |
| F02 | Security Provider / Vault / TLS adapter; §§6,12 | S01/S06; private CA file, valid/invalid chain, mTLS, rotation |
| F03 | Subscription Service; §7 | Mixed SUBACK, alias reset, reconnect, stale acks |
| F04 | Ingress and Topic Projection; §8 | Exact empty levels, simultaneous profile, bounded tree |
| F05 | Payload worker/diff/schema; §8 | Binary fidelity, unsafe payload and limits |
| F06 | Copy/Extraction; §10 | Stable selected ID, JSONPath types, binary round-trip |
| F07 | Publish Service; §7 | QoS status, unknown send, stale target, retained/replay |
| F08 | History and Persistence; §9 | E2E-05, S04/S05; per-topic/global, pins, crash, scope |
| F09 | Query Service; §10 | E2E-07; scoped query, timeout, consistent coverage |
| F10 | Export/stream writer; §10 | E2E-06; atomic file, partial line, rotate, disk full |
| F11 | Persistence/Workspace; §§9,11 | E2E-08; safe migration, no auto publish, locked vault |
| F12 | Observability; §14 | Safe errors, counters, logs and diagnostics |
| F13 | Desktop/platform; §§3,11,16 | S08; OS installer, permission and accessibility |
| F14 | Broker Host; §15.1 | Later E2E-02, secure listener |
| F15 | Queue Service; §15.2 | Later E2E-03, bounded/atomic enqueue |
| F16 | Rule Engine; §15.3 | Later E2E-03, scoped matching and outcomes |
| F17 | Scheduler; §15.4 | Later E2E-04, claim/cancel/unknown |
| SEC-01–10 | §§3,6,9–12,16 | Threat-model controls and security verification |
| REL-01–09 | §§5,7–11,13–16 | Concurrency, fidelity, recovery, overload and traceability |
| Performance/operations | §§13–14,16 | Approved benchmarks, failure injection and runbooks |

### 17.2 Outstanding product/architecture approvals

| PRD decision | Architecture proposal / unresolved detail | Gate |
|---|---|---|
| Q01 | System-only/custom-only trust; combined trust deliberate approval; chain/identity verification mandatory | F02 |
| Q02 | Bounded CA bundles, PEM/DER/PKCS#12 compatibility tested; self-issued leaf and revocation/expiration policy explicit | F02 |
| Q03 | Vault-backed encrypted persistence by default proposed; approve key recovery, protected backups, unlock/session-only and deletion behavior | F02/F08/F11 |
| Q04 | Session defaults, stable IDs, actual protocol durable state, startup reconnect/retry/shared subscriptions | F01/F03 |
| Q05 | Test profile, supported rate/brokers and aggregate limits from §13; tune after measurement | Release |
| Q06 | History ordinary/pin quotas, display-only pause proposed, clear cutoff/pin inclusion, default persistence | F08 |
| Q07 | Parser limits/encodings/schema dialect/duplicates/precision and diff contract | F05/F06 |
| Q08 | Safe regex/JSONPath grammar, date/time/type/case semantics, live vs snapshot | F06/F09 |
| Q09 | MQTT 5 property coverage, offline publish disabled proposed, templates and destructive replay confirmation | F07 |
| Q10 | Versioned export schemas, raw multi-record framing, transformations, overwrite/checkpoint/rotation and overload | F10 |
| Q11 | Single owner proposed, import/update collisions, active edit/delete, migration/backups/draft policy | F01/F11 |
| Q12 | Framework/library audit, supported OS/CPU/brokers, signing/update channel and accessibility/load | Release |
| Q13 | Later broker loopback, remote listener TLS/auth/ACL and persistence policies | F14 |
| Q14 | Queue/routing delivery, durability, ordering, claims/retry/DLQ, rule grammar | F15/F16 |
| Q15 | Job recurrence/DST, missed/offline policy, claim/cancel/retry and background execution | F17 |

### 17.3 Key risks and remaining work

- Existing repository/framework and actual MQTT, storage and credential libraries were not available for architectural audit. Confirm adapter support, runtime isolation/security capabilities and migration feasibility before selecting technologies. No assumption that existing prototype defects are still present or fixed.
- Exact physical database schema, DDL, indexes, migrations and encryption compatibility need dedicated database architecture and security testing. Logical inventory deliberately imposes no table-count cap.
- TLS verification is mandatory, but cross-platform trust store behavior, revoked-certificate policy, PKCS#12 compatibility and vault availability cannot be guaranteed until real platform tests.
- Numerical budgets are proposed for test planning only; actual validated capacity, release targets and resource budgets require measurement and owner approval.
- Broker/network and external file effects cannot be made atomic with local transactions. Unknown results, protocol duplicates, partial file recovery and offline later scheduler behavior are explicit.
- Future broker/queue/rule/scheduler architecture defines boundaries and safety, not unapproved business semantics or release readiness.

## 18. References

- Primary requirements: UniMQ_PRD_v1.0.md; features F01–F17, nine workflows and security/reliability criteria.
- [OASIS MQTT 3.1.1 standard](https://docs.oasis-open.org/mqtt/mqtt/v3.1.1/mqtt-v3.1.1.html)
- [OASIS MQTT 5.0 standard](https://docs.oasis-open.org/mqtt/mqtt/v5.0/mqtt-v5.0.html)
- [RFC 9325 — Recommendations for Secure Use of TLS/DTLS](https://www.rfc-editor.org/rfc/rfc9325.html)
- [RFC 9525 — Service Identity in TLS](https://www.rfc-editor.org/rfc/rfc9525.html)
- [SQLite WAL documentation](https://www.sqlite.org/wal.html) — concurrency/checkpoint behavior for candidate storage architecture; encrypted implementation must be separately validated.
- [Electron Security guidance](https://www.electronjs.org/docs/latest/tutorial/security) — applicable if the desktop shell is Electron; equivalent controls required for other runtimes.
- [OWASP XML External Entity Prevention](https://cheatsheetseries.owasp.org/cheatsheets/XML_External_Entity_Prevention_Cheat_Sheet) — untrusted XML processing.

**Architecture status:** This document is the recommended implementation architecture covering every PRD feature and release gate. It is a design, not a certified implementation, penetration-test result, performance benchmark or approved detailed technology stack. Validate decisions and compatibility, implement the modules, and collect acceptance evidence before claiming production readiness.
