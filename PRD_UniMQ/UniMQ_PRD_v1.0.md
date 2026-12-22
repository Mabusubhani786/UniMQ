# UniMQ — Product Requirements Document (PRD)

| Document attribute | Value |
|---|---|
| Product | UniMQ |
| Document version | 1.0 |
| Status | Proposed baseline for approval and delivery planning |
| Product type | Cross-platform desktop MQTT client and message exploration platform |
| Target platforms | Windows, macOS, Linux |
| Source | UniMQ_Requirements(1).md and the requested explicit TLS and CA certificate-file support |
| Scope | Core client capabilities and identified future broker, queue, rule and scheduling capabilities |

## 1. Executive Summary

UniMQ provides a unified desktop environment for securely connecting to MQTT brokers, subscribing to topics, observing and exploring live communication, inspecting and copying payloads, publishing messages, maintaining bounded message history, searching historical data, and exporting or streaming messages to files. It must support multiple independent broker connections concurrently without compromising connection isolation, message integrity, application responsiveness or credential confidentiality.

The product evolves from the reported Phase 1 desktop prototype into a production-capable MQTT client. Embedded broker, queue management, conditional routing and job scheduling are identified extensions, not assumed to be implemented or required for the core release.

### 1.1 Product vision

Enable users to understand, troubleshoot and interact with MQTT systems from a single reliable, secure and efficient desktop application.

### 1.2 Business objectives

- Reduce time required to establish, troubleshoot and reuse broker connections.
- Make large MQTT topic hierarchies and complex payloads easy to explore.
- Support repeatable, validated publishing and subscription operations.
- Preserve useful diagnostic evidence through bounded history, search and export.
- Protect credentials, certificates, private keys and potentially sensitive messages.
- Provide predictable behavior at realistic message rates and under network, disk and process failures.
- Support future local broker, routing, queue and scheduling capabilities without changing the fundamental client workflows.

### 1.3 Success indicators

| Indicator | Measurement |
|---|---|
| Secure connectivity | Successful connections using each supported transport and authentication combination; rejection of invalid certificates |
| Workflow completion | Connect → subscribe → receive → inspect → publish → observe independently received message |
| Isolation | No message, credential, subscription or publish operation crosses a connection boundary |
| Data fidelity | Lossless original payload bytes across receive, history and raw export |
| Bounded operation | History, parsing, queues and streaming stay within configured resource budgets |
| Reliability | Recoverable connection, disk and restart failures with explicit status and loss indicators |
| Usability | Users can find concrete topics, copy structured values, search persisted history and export filtered records |

Numerical performance, supported load and recovery targets must be agreed and verified against representative brokers, platforms and message workloads before production release; no unverified SLA is implied.

## 2. Scope and Requirement Convention

### 2.1 Core release scope

- MQTT 3.1.1 and MQTT 5.0 client; TCP, TLS, WebSocket and secure WebSocket.
- Independent broker profiles, authentication, TLS encryption, CA certificate-file import, mutual TLS, and secure local credential storage.
- Subscriptions, topic discovery, hierarchy, filtering, selection and interactive publishing.
- Payload inspection, format detection, copying, replay, schema inference and validation as specified below.
- Message history, search, export, live file streaming and desktop persistence.
- Connection monitoring, diagnostics, themes, shortcuts, command palette and cross-platform installation.

### 2.2 Later release scope

- Embedded MQTT broker (Phase 2, as reported).
- Message queues and conditional rule engine (later phases; exact phase boundaries to confirm).
- Delayed and scheduled publishing (Phase 4, as reported).

### 2.3 Out of scope unless approved

Cloud synchronization, hosted broker service, SaaS multi-tenancy, separate application accounts/RBAC, team collaboration, remote administration, IoT device provisioning, custom protocol support unrelated to MQTT, external notification services and unrestricted user scripts. No UI layout, project directory structure, database schema or technology stack is prescribed by this PRD.

### 2.4 Requirement classifications

- **C — Confirmed:** directly stated in the supplied requirements or user clarification.
- **D — Derived:** essential behavior needed to make a confirmed feature correct, secure or testable.
- **R — Recommended:** proposed enhancement or safe default requiring review.
- **Q — Clarification required:** incomplete decision; do not treat this as approved behavior.
- **L — Later scope:** identified future capability, with detailed policies deferred until approval.

Priorities: **P0 Critical** for correctness/security; **P1 Core** for complete initial product; **P2 Enhancement** for valuable extensions; **P3 Future** for optional advanced work. Priority labels do not represent verified implementation status. The original priorities are retained at module level; individual high-risk safeguards may be P0 even within P1 features.

## 3. Actors and Permissions

| Actor | Access and responsibility |
|---|---|
| Desktop operator (developer, IoT engineer, integration engineer, administrator or support engineer) | Manage local profiles and workspaces; connect, subscribe, view, copy, search, publish and export within broker-granted privileges |
| External MQTT broker | Authenticate clients, enforce broker permissions, process MQTT sessions, subscriptions and messages, and return protocol acknowledgements or errors |
| External MQTT client | Publish or receive messages through a broker; later may connect to the embedded broker |
| Operating-system user/security service | Control local data and file permissions, secure credential storage and access to selected files |
| Local operator of future services | Explicitly start/stop embedded broker, queues, rules and scheduler; detailed privileges depend on future policy |

UniMQ is a local desktop product, not a hosted authorization service. Broker publish/subscribe permissions are authoritative; local controls must not imply access to an unauthorized topic or bypass broker ACLs. The desktop operator can manage locally held data subject to OS permissions. App-level user roles or multi-user sharing are not confirmed. No capability may accept a connection identity solely from whichever workspace is currently visible.

## 4. Features and Priorities

| ID | Feature | Priority | Scope |
|---|---|---|---|
| F01 | Broker profiles and connection lifecycle | P0 | Core |
| F02 | TLS, CA certificate files and authentication | P0 | Core |
| F03 | Subscription management | P0 | Core |
| F04 | Hierarchical topic explorer | P0 | Core |
| F05 | Payload inspection and parsing | P0 | Core |
| F06 | Format-aware copying and extraction | P0 | Core |
| F07 | Message publishing and replay | P0 | Core |
| F08 | Bounded message history and pins | P1 | Core |
| F09 | Message search and filters | P1 | Core |
| F10 | Message export and live file streaming | P1 | Core |
| F11 | Workspaces, profiles and state restoration | P1 | Core |
| F12 | Monitoring and diagnostics | P1 | Core |
| F13 | Desktop usability and distribution | P1 | Core |
| F14 | Embedded MQTT broker | P2 | Later |
| F15 | Message queues | P2 | Later |
| F16 | Conditional rule engine | P2 | Later |
| F17 | Job scheduler | P2 | Later |

Each requirement below is identified under its feature number, given a classification and assigned a priority (default is the feature priority). All P0/P1 core requirements need approved acceptance evidence before release; recommendations within them must be accepted, revised or rejected with traceability.

## 5. Detailed Functional Requirements

### F01 — Broker Profiles and Connection Lifecycle [P0]

**Objective and value:** create and reuse reliable connection configurations and operate multiple broker sessions without targeting the wrong broker.

**Actors and access:** local operator manages own accessible profiles; broker enforces authentication and protocol capabilities. **Preconditions:** profile validated, credentials/certificates available if required, network accessible. **Postconditions:** connection state reflects actual handshake result; no failed operation mutates another profile.

| Field | Requirements |
|---|---|
| Profile identity/name | Stable unique internal identifier; user-defined display name (name uniqueness policy Q) |
| Endpoint | Hostname or IPv4/IPv6 address; port validated in 1–65535; WebSocket endpoint path and any required query values stored without leaking secrets |
| Protocol version | MQTT 3.1.1 or 5.0; explicit user selection; unsupported version reported |
| Transport | TCP, TLS, WS, WSS; port alone never determines encryption |
| Authentication | Anonymous or username/password; mTLS/trust mode per F02 |
| Client ID | User-defined or generated; stable when session continuity is requested; duplicate live ID on same broker may cause takeover |
| Keep alive | Protocol-valid value; explain disabled heartbeat where supported |
| Session | Clean Session for 3.1.1; Clean Start and Session Expiry Interval for 5.0 |
| Connection timeout | Positive bounded waiting time with cancel capability |
| Reconnect | Configurable enablement, exponential backoff, retry policy; jitter recommended |
| MQTT 5 settings | Relevant negotiated protocol properties; unsupported controls disabled for 3.1.1 |

**Requirements**

- F01.01 [C] Create, save, edit, duplicate, delete, import and export broker profiles; allow selection by stable ID.
- F01.02 [D] Save & Connect commits valid profile settings first, connects using the exact saved ID and configuration revision, and reports persistence or connection failure separately. Failed persistence must prevent the unintended connection.
- F01.03 [C] Connect to multiple independent profiles at once and show state, health and errors per connection.
- F01.04 [D] Connection states: disconnected, connecting, connected, reconnecting, disconnecting, failed. Update connected only after successful MQTT acknowledgement, not just after TCP socket creation.
- F01.05 [D] Associate each asynchronous operation with its profile, live connection generation and operation ID. Ignore stale results from canceled/replaced sessions, including late acknowledgements. Serialize conflicting lifecycle commands per profile.
- F01.06 [C] Retry transient failures with exponential backoff when enabled; manual disconnect/cancel stops retry. Do not retry invalid certificates/authentication indefinitely without intervention.
- F01.07 [D] Provide actionable redacted error classes: network/DNS, timeout, TLS, authentication, protocol mismatch, broker rejection, connection takeover, local storage failure. Do not expose secret-containing raw exceptions.
- F01.08 [D] Respect the actual client ID and broker session acknowledgement; surface takeover conflicts; recommend distinct IDs for independent sessions.
- F01.09 [R] For an active-profile edit affecting connection security or endpoint, stage the new settings and reconnect explicitly; do not mutate the active session silently.

**Workflow:** create/select → configure → validate → save → connect → handshake/TLS (F02) → connected or failed → disconnect/cancel/reconnect. A rejected credential, unreachable host or timeout returns safe retry options. Deleting an active profile requires explicit resolution of live connection and local history consequences (F11).

**Data and interactions:** profile ID, configuration revision, endpoint, protocol, settings, secure credential references; operation ID/status, negotiated properties, timestamps and redacted errors. Commands: save/import/export/connect/cancel/disconnect/reconnect; events: connection-state changes and protocol capabilities. Broker CONNECT/CONNACK and DISCONNECT; no public REST API assumed.

**Acceptance criteria**

- Given A and B, when A is edited and Save & Connect invoked while B is visible, then the saved A configuration is used and B remains unaffected.
- Given a pending attempt, when canceled and a late success arrives, then the connection is closed/ignored and canceled state remains.
- Given an accepted broker connection, when the network drops, then retry follows the configured policy and manual stop cancels it.
- Given a failed broker handshake, when the UI shows state, then it is not marked connected.

**Gaps and risks:** retry limits/defaults, duplicate-name policy, maximum simultaneous connections, active edit and profile-deletion policies. Core defect reported: Save & Connect may target the wrong profile; verify against code and regression-test.

### F02 — TLS Encryption, CA Certificate Files and Authentication [P0]

**Objective and value:** protect MQTT traffic in transit, authenticate the intended broker, and support enterprise/private-CA and mutual TLS configurations.

**Actors and access:** operator selects configured trust and identity files; OS secure storage protects private material; broker validates client identity and authorization. **Preconditions:** supported TLS transport, valid trust source, reachable endpoint; valid client cert/key where required. **Postconditions:** session establishes only with an acceptable TLS handshake and successful MQTT authentication; failure cannot fall back silently to plaintext.

#### F02.1 Supported security configurations

| Mode | Transport | Trust source | Client identity |
|---|---|---|---|
| Anonymous or username/password without TLS | TCP or WS | None | None; explicit insecure transport |
| Server-authenticated TLS | TLS or WSS | System-trusted CA | Optional MQTT username/password |
| Private-CA TLS | TLS or WSS | Imported CA cert/bundle, or an already trusted private CA | Optional MQTT username/password |
| Mutual TLS | TLS or WSS | System trust or imported CA | Client certificate and matching private key; optional MQTT username/password |

TLS is a mandatory product capability; using TLS on a specific connection depends on explicit connection configuration. Prefer encrypted transport for production; plainly identify non-encrypted connections and warn about credentials/messages sent without encryption.

#### F02.2 Certificate and encryption inputs

| Setting | Requirement |
|---|---|
| Enable TLS | Selecting TLS or WSS activates encryption; never infer from port alone |
| TLS protocol | Support TLS 1.2 and TLS 1.3 where underlying platform/library permits; reject obsolete versions per recommended secure baseline (R) |
| CA certificate file | Import .pem, .crt or .cer containing a supported X.509 certificate encoding; CA bundle where supported |
| Trust source | System trust or profile-specific custom CA; explicit trust scope and no hidden global trust-store changes |
| Client certificate | .pem, .crt, .cer where compatible; support client chain |
| Private key | .key or .pem where compatible; encrypted key passphrase supported |
| PKCS#12 | .p12 or .pfx container when compatible; handle protected containers and select compatible identity |
| Server verification | Verify certification path and negotiated server identity by default |
| Hostname verification | Match expected DNS name or IP address against appropriate certificate identity; SNI where applicable |
| Username/password | Optional MQTT authentication; relevant protocol and broker rules apply |
| Certificate metadata | Name, subject/issuer, validity period and fingerprint; redact sensitive paths where appropriate |

**Requirements**

- F02.01 [C] Support TLS and WSS transports; encrypted traffic must be supported with MQTT 3.1.1 and 5.0. Never silently downgrade to TCP/WS.
- F02.02 [C] Provide a dedicated **CA Certificate File** import action on secure broker profiles. Read and validate file contents, not extension alone. Accept compatible PEM and DER encoded X.509 CA certificates in .pem/.crt/.cer files; clearly report unsupported encodings or wrong file roles. A supported CA bundle may hold multiple CA certificates.
- F02.03 [D] Support public/system-trusted brokers without requiring a custom file; accept private/self-managed CA files for brokers whose issuer is not publicly trusted. A self-issued broker certificate is accepted only through an explicitly supported trust configuration and valid identity verification; no implicit acceptance.
- F02.04 [D] Keep custom trust profile-scoped; indicate the active trust source. Prefer explicit system-only or custom-only selection; whether a combined trust mode is needed is Q. Imported trust must not alter OS global trust implicitly.
- F02.05 [C] Validate certificate structure, appropriate role, validity interval, compatible private key and certificates; reject corrupt, expired or not-yet-valid configured certificates and incompatible key material. Actual server chain and hostname validity must be verified during handshake, not inferred from file import alone.
- F02.06 [C] Support client certificate + private key + optional passphrase for mTLS; support .p12/.pfx identities where compatible. A client identity must never be confused with the CA trust input. Invalid passphrases/containers and cert/key mismatch produce safe errors.
- F02.07 [D] Default to server certificate-chain validation and hostname/IP identity verification. Reject mismatch, untrusted issuer, invalid chain, expired server identity or failed handshake. Do not offer insecure bypass in the approved production baseline; any requested exception requires explicit security review, documented scope and an approved policy.
- F02.08 [C] Store passwords, private keys and passphrases securely through OS secure storage where available. Use secure references in profiles; never include secrets in logs, telemetry or default exports. If durable secret storage is unavailable, offer session-only use or an explicitly approved secure alternative; do not fall back to plaintext.
- F02.09 [D] Manage imported file material safely: use bounded reads, local file permissions, no execution of contents, no secret byte display or copying into unrelated profiles; validate replacements before activation. Import cancellation and failures preserve the prior valid configuration. Reconnect explicitly to apply changed trust/identity settings.
- F02.10 [D] Display encryption status only after verified TLS handshake; clearly distinguish missing CA file, untrusted CA, expired certificate, hostname mismatch, client authentication failure, password error and unsupported TLS version. Show non-secret certificate metadata without exposing private key bytes or passphrases.
- F02.11 [R] Support certificate expiration warnings with configurable lead time and clear reimport/rotation guidance; warning timing to confirm.
- F02.12 [D] Credentials, CA trust, TLS state, mTLS identity and configuration revisions are isolated between broker profiles. Do not reuse unrelated secrets on profile duplication/import unless the operator explicitly authorizes association.

**Workflow — private CA TLS**

1. Create or edit a profile and select TLS or WSS.
2. Enter endpoint, port, MQTT version and optional broker credentials.
3. Choose custom CA trust and select a CA certificate file.
4. UniMQ validates file role/encoding and certificate metadata; show success or actionable failure.
5. Save trust reference and profile securely. Connect using the selected configuration.
6. Establish verified TLS, validate endpoint identity and perform MQTT CONNECT.
7. Show encrypted connected state only after successful protocol authentication.
8. If the broker requires mTLS, import compatible client cert and key or PKCS#12 identity before connecting; prompt securely for passphrase.
9. To rotate a CA or identity, import and validate replacement and reconnect. Retain prior settings if import fails.

**Data and system interactions:** profile ID, transport, trust mode, CA fingerprint/reference, client certificate chain reference, secure key/passphrase/password references, negotiated TLS version, verification result and redacted reason codes. Local file picker, OS key service, TLS stack and external broker; no external certificate-upload service required.

**Acceptance criteria**

| ID | Given | When | Then |
|---|---|---|---|
| AC-F02-01 | Trusted public-CA broker | Connect using TLS/WSS and system trust | Establish encryption and successful MQTT session without custom file |
| AC-F02-02 | Broker signed by a private CA | Import correct CA file and connect to matching host | Verify chain/identity and connect securely |
| AC-F02-03 | Same broker without correct trust | Connect | Reject trust failure, never downgrade |
| AC-F02-04 | Correct CA and server identity mismatch | Connect | Reject hostname/IP verification failure |
| AC-F02-05 | Malformed certificate, wrong file type or invalid validity period | Import | Report specific validation failure, preserve existing settings |
| AC-F02-06 | Broker requires mTLS | Supply matching certificate/key or valid PKCS#12 | Authenticate if broker permits; incorrect key/passphrase fails safely |
| AC-F02-07 | Two profiles with separate CAs | Connect concurrently | Each validates using its own trust and identity |
| AC-F02-08 | Stored TLS credentials | Export profile and inspect logs | No password, key bytes or passphrase is present |
| AC-F02-09 | Secure storage unavailable | Save credentials | No silent plaintext persistence; session-only or approved alternative |
| AC-F02-10 | Valid CA replacement and active connection | Apply changed trust | Old session is not misrepresented as reverified; explicit reconnection applies new trust |
| AC-F02-11 | TLS attempted against plaintext endpoint | Handshake fails | Show TLS/protocol error, no fallback to unencrypted connection |

**Gaps and risks:** cross-platform trust/key-store compatibility, CA bundle formats, PKCS#12 algorithm compatibility, revocation policy, certificate expiration warning defaults and system plus custom CA combination. Test on all supported platforms and actual public/private test CA chains. Standards references in §13. Security defaults are derived/recommended controls, not proof of implemented security.

### F03 — Subscription Management [P0]

**Objective/value:** reliably select MQTT communication to observe while respecting broker permissions and protocol semantics.

**Actors/preconditions/postconditions:** operator with connected profile and authorized filters; broker processes SUBSCRIBE/UNSUBSCRIBE. State reflects desired filters, acknowledged filters and granted QoS; unsubscribe does not erase history implicitly.

- F03.01 [C] Add/remove one or more filters dynamically; support exact names and MQTT wildcards + and # with QoS 0/1/2.
- F03.02 [D] Validate UTF-8 strings and MQTT topic-filter rules: preserve case, whitespace and empty levels; + occupies an entire level, # occupies the final whole level or entire filter; respect special $ topic matching rules. Reject invalid filters without sending.
- F03.03 [D] Track pending, acknowledged, rejected, pending removal, removed and uncertain states per filter. Support mixed success/failure of multi-filter SUBACK or MQTT 5 UNSUBACK; display broker-granted rather than requested QoS when different.
- F03.04 [C] Avoid duplicate identical operations; editing QoS/options for an existing filter is an intentional replacement. Overlapping filters are legitimate and may yield repeated delivery; do not promise application-level deduplication.
- F03.05 [C] Save subscription presets; restore desired subscriptions after reconnect based on clean-session/start, Session Present, session expiry and actual client-side session records. Preserve user removals and reconcile uncertainty without recreating deleted intent.
- F03.06 [C] MQTT 5 options include No Local, Retain As Published, Retain Handling and valid subscription identifiers where supported. Honor broker-advertised restrictions. Resolve inbound topic aliases in the connection scope (reset on new network connection), never display alias-only data as an empty concrete topic.
- F03.07 [D] Keep filter sets and packet correlation isolated per connection; handle rapid subscribe/unsubscribe, disconnect before ack, broker ACL rejection and reconnect race; stale acks cannot overwrite newer intent.
- F03.08 [Q] Shared subscriptions ($share/...) scope and behavior; if included, validate according to MQTT 5 and broker capability rather than silently treating them as plain filters.

**Workflow:** select active profile → enter filters/QoS/options → validate → submit → show individual acknowledgements/errors → receive matching messages → edit/remove/preset → reconnect and reconcile.

**Data/interactions:** profile and session identity, filter string, requested/granted QoS, MQTT 5 options, desired state, ack result/reason, timestamps. MQTT SUBSCRIBE/SUBACK, UNSUBSCRIBE/UNSUBACK and session context.

**Acceptance criteria:** Given invalid filter a/#/b, when subscribing, then reject locally. Given two filters and mixed SUBACK outcomes, when acknowledged, then only successful filter is active. Given a new clean session, when reconnecting, then restore approved desired filters once. Given an alias on a new network connection with no mapping, when processing it, then reject malformed alias usage according to protocol rather than assigning data to the wrong topic. Given unauthorized unsubscribe or network timeout, show accurate uncertain/error state.

**Gaps:** shared subscriptions, offline filter editing, bulk limit, session persistence support across restart and reconnect resubscription policy. Depend on F01/F02; feeds F04/F08.

### F04 — Hierarchical Topic Explorer [P0]

**Objective/value:** turn received topic paths into navigable, real-time broker-specific hierarchies, without claiming a complete broker topic inventory.

- F04.01 [C] Discover concrete topics exclusively from observed messages; group by connection and exact slash-separated levels; support a node that is both a publish destination and ancestor. An ancestor inferred from children is not evidence of published messages on that ancestor.
- F04.02 [D] Preserve exact topic names, Unicode, case, empty/leading/trailing levels and slash paths. Render meaningful placeholders for empty labels without altering copied names.
- F04.03 [C] Expand/collapse branches or tree; filter/search/sort; show latest available payload, timestamps, counts and activity heatmaps. Label counters (observed vs retained/visible) and last-seen data accurately.
- F04.04 [C] Favorites, persistent topic pins and subscription presets; export/copy selected topics or branches, preserving concrete topic paths.
- F04.05 [C] Selection of a concrete topic populates F07 with the exact path and connection. Do not auto-publish, change QoS or silently overwrite a user-edited draft; prompt or retain per approved draft policy.
- F04.06 [D] Bound tree memory and update/render work; incremental coalesced UI updates must not coalesce/drop underlying history records invisibly. Display completeness/eviction status and distinguish live vs restored data.

**Actors/preconditions:** operator, received valid topic events or restored history; broker controls which topics are visible. **Workflow:** receive → normalize protocol framing only (resolve aliases; preserve topic string) → upsert tree → navigate/filter → select → inspect/copy/export/publish. **Postconditions:** no cross-broker leakage; selected path and latest message are consistent.

**Data/interactions:** profile ID, exact topic, ancestor keys, associated message IDs, counters and selection; F03/F05/F06/F07/F08/F10/F11.

**Acceptance criteria:** Given messages at a and a/b plus a//b, then all exact paths remain independently selectable. Given profiles A/B with the same topic, when A receives data, B's tree is unchanged. Given an unobserved branch, show only discovered information. Given burst traffic, then UI stays usable within approved load budget, with any loss shown.

**Gaps:** count semantics after clearing history, limits/eviction of topic metadata, draft-switch behavior and heatmap intervals.

### F05 — Payload Inspection and Safe Parsing [P0]

**Objective/value:** inspect messages in useful representations without changing the original payload.

**Actors and conditions:** operator with locally received or published records. Input is exact payload bytes and metadata; output is a derived view, not a replacement for original bytes. Empty payload is valid; malformed payload is not automatically a malformed MQTT message.

| Format | Inspection / validation behavior |
|---|---|
| JSON | Expand/collapse object and array nodes; scalar types; distinguish valid null/false/zero from missing values; prevent precision loss and disclose duplicate-key ambiguity |
| Plain text | Display decoded text with explicit encoding/invalid-byte indication |
| XML | Structured tree; no external entities, network/file access or unsafe document expansion |
| YAML | Safe data-only parse; no arbitrary object construction or unbounded alias expansion |
| CSV | Tabular view with delimiter, quote and encoding handling; retain original source |
| HEX | Lossless byte representation; do not reinterpret HEX-looking text as decoded bytes without clear mode |
| Base64 | Encoded and decoded views with explicit interpretation; validate decoding |
| Binary/unknown | Raw byte/HEX inspection and lossless export |
| Numeric/Boolean | Typed value when correctly detected/selected; distinguish source text from JSON scalar |

- F05.01 [C] Preserve received bytes and metadata; perform optional automatic detection with manual format override. Show detected/interpreted format, invalid encoding and ambiguity. Retain original on parse failure.
- F05.02 [C] Provide expandable hierarchies for structured formats and tabular CSV view; allow nested properties/arrays and selected values. Show bytes, payload size and timestamp; permit raw view for every payload.
- F05.03 [D] Treat payload, topic, metadata and schema as untrusted input. Render as inert content, disable executable HTML/JS and external entity/resource loading; use safe parsers with bounds on size, depth, node counts and processing time. Avoid prototype/object injection and parser execution features.
- F05.04 [D] Handle invalid UTF-8, malformed JSON/XML/YAML/CSV, binary bytes, empty payload, enormous/deep values, numeric precision beyond runtime defaults, duplicate keys and ambiguous formats. Offer raw inspection without fabricating a successful parse.
- F05.05 [C] Support payload diff, inferred JSON schema, validation against selected schema and persistent message pins; schema inference is descriptive, may be incomplete and must not mutate message or block receive. [R/P2] Clearly compare differences and allow reuse of inferred schema after explicit review.
- F05.06 [D] Parse on demand/with bounded asynchronous work; cancel stale parse requests on message selection change. A failed parse cannot interrupt connection processing or history ingestion.

**Workflow:** choose concrete topic/message → view detected format → expand/inspect → switch format/raw view → optional diff or schema validation → copy/export/replay. **Postconditions:** bytes unchanged, derived errors visible.

**Data/interactions:** message ID, original bytes, type/encoding hints, derived parse state, selected property path, optional schema, validation errors; F04/F06/F07/F08. No external parser service required.

**Acceptance criteria:** Given malformed JSON, display error and original bytes. Given binary 00/FF or invalid UTF-8, raw/HEX export round-trips exactly. Given XML referring to external file, parsing performs no access and fails safely. Given a deeply nested payload exceeding approved limits, parsing stops whilst receive processing continues. Given manual view changes, original bytes and selected message identity remain unchanged.

**Gaps:** encoding support, schema dialect/version, parser size/depth ceilings, structured duplicate keys and diff semantics. The source identifies additional formats as proposed enhancements; validate compatibility and coverage rather than assuming they are implemented.

### F06 — Format-Aware Copy and Data Extraction [P0]

**Objective/value:** enable exact and useful reuse of message and topic data without unwanted conversions.

- F06.01 [C] Copy topic name/path independently of payload; copy original text where valid and formatted content for selected representation.
- F06.02 [C] Copy selected property, key, scalar value, object or array while preserving applicable types; support JSON property paths and JSONPath extraction. Specify whether output is JSON literal, raw string or formatted data.
- F06.03 [C] Copy selected topic branch as an explicit structured representation preserving concrete topic paths, values, types and broker context; preview content and scope (latest or selected/history messages) rather than silently selecting everything.
- F06.04 [C] Use HEX/Base64 as lossless clipboard representation for binary; offer raw-byte file export (F10). Never present lossy text conversion as byte-exact.
- F06.05 [D] Resolve selected message/property using stable identity, not whichever latest message arrives during copying. Clipboard errors are visible. No credentials/private keys by default; copied payloads may contain user data and are an explicit disclosure.
- F06.06 [D] Bound JSONPath evaluation/clipboard operation size, prevent expression execution and excessive recursion. Large selections may require export or explicit truncation notice; never silently truncate.

**Actors and access:** local operator with access to selected topic/message. **Workflow:** select → choose copy mode → validate/prepare representation → copy → report success or failure; no MQTT operation. **Postconditions:** selected data matches mode; source remains unchanged.

**Data/interactions:** scoped message/topic IDs, property selectors, representation type, output size; system clipboard, F04/F05/F08/F10.

**Acceptance criteria:** Given a selected property with value false, then copy preserves false rather than omitting it. Given a message updated in UI during copy, then copy uses the originally selected message. Given invalid JSONPath, then show error without copying wrong value. Given binary data, decoding copied Base64 yields identical bytes.

**Gaps:** branch representation contract, JSONPath dialect, clipboard limits, whether includes timestamps/multiple records. Use explicit preview and versioned export format pending approval.

### F07 — Message Publishing, Templates and Replay [P0]

**Objective/value:** send controlled messages to the intended broker and destination with reliable feedback.

| Input | Validations |
|---|---|
| Target profile/connection | Explicit stable connection ID; require connected state unless separate offline queue approved |
| Topic | Non-empty concrete MQTT topic name; valid protocol UTF-8 and byte limit; no + or #; never trim/normalize meaningful characters |
| Payload | Text, structured input, bytes or explicit HEX/Base64 decode; empty payload allowed; selected mode controls validation |
| QoS | 0, 1 or 2, subject to negotiated broker capability |
| Retain | Explicit flag; broker support; zero-length retained publish may clear prior retained message |
| MQTT 5 properties | Applicable properties such as content type, payload format indicator, message expiry, response topic, correlation data and user properties; validate allowed multiplicity, lengths, ranges and negotiated packet size |
| Template/preset | Local definition; preview rendered bytes/topic; missing values and invalid syntax reported |

- F07.01 [C] Select concrete topic to populate publish target (F04), or enter manually. Edit payload, QoS, retain, properties, preview formatting and validation. Preserve drafts unless explicitly overwritten.
- F07.02 [D] Validate all inputs and negotiated capabilities before submission; apply format validation only in explicit structured mode. No wildcard topic destinations. Show actual target and effective parameters at send time.
- F07.03 [C] Publish with QoS 0/1/2, retained messages and MQTT 5 properties; MQTT 3.1.1 must not send MQTT 5-only fields.
- F07.04 [D] Distinguish local validation, queued/submitted to client, protocol acknowledgement/completion, failed, canceled before send, or outcome unknown. QoS 0 has no broker acknowledgement; QoS 1/2 completion does not prove subscriber delivery or downstream application processing. Observed receipt is a separate inbound event and may be ambiguous without a correlation mechanism.
- F07.05 [D] Capture immutable publish intent, internal operation ID and connection generation. Prevent duplicate UI submission for the same pending operation while allowing a deliberate new send. Do not automatically retry ambiguous application-level publish attempts; protocol retransmission for the MQTT session is separate.
- F07.06 [C] Save reusable templates/presets, publishing history, and replay selected stored messages. Replay copies original bytes and relevant properties into an editable draft; operator confirms destination, retain and expiry context; do not automatically replay on opening history.
- F07.07 [R] Require explicit confirmation for destructive retained-clear operation and replay to a different broker; local draft review recommended for bulk/automation.
- F07.08 [D] Apply payload bounds and broker packet/receive limits, backpressure and permission errors; failure must never route to a different connection. A changed selection after submission cannot retarget any operation.

**Actors/preconditions:** connected profile; operator enters/chooses valid topic; broker authorization authoritative. **Workflow:** select target → configure → validate/preview → send → capture status → optional independently observed receipt → history/replay. If broker rejects or disconnects, display result or uncertainty; never falsely mark success.

**Data/interactions:** operation ID, profile ID, connection generation, target, payload bytes, QoS/retain/properties, statuses/timestamps/reason; MQTT PUBLISH and appropriate QoS acknowledgements; F01–F05, F08/F12.

**Acceptance criteria:** Given selected broker A/topic x and user switches to B during send, then message goes only to A/x. Given wildcard topic, then no publish sent. Given QoS 0 submission, then UI does not claim broker ack. Given QoS 1 broker failure or disconnect before ack, show failure/unknown as supported. Given zero-byte retained publish, warn of retained-state effect (R). Given replay of binary payload, exact bytes reach validated target.

**Gaps:** MQTT 5 advanced properties and feature capability matrix, template variable syntax, draft handling, offline publishing policy and replay confirmation. Source-reported Publish panel is unwired; verify implementation and complete end-to-end.

### F08 — Bounded Message History and Persistent Pins [P1]

**Objective/value:** retain actionable evidence with predictable local resource use.

- F08.01 [C] Support configurable per-topic and global ordinary-history limits, in-memory and persisted modes, retention policies and bounded memory/disk. With topic limit 50 and 60 sequential observations on the same topic, retain latest 50 in ordinary history when global/age limits do not further constrain them.
- F08.02 [C] Store message ID, connection/profile, exact topic, bytes, local observation timestamp, direction (inbound/outbound), QoS, retain flag, payload size and available protocol metadata. Outbound operations store their outcome distinct from independent inbound receipt.
- F08.03 [D] Deterministic ordering using local ingestion sequence and timestamps; distinguish broker-supplied/embedded time when available. Preserve observable duplicate deliveries; do not deduplicate merely by equal payload/topic.
- F08.04 [C] Sort, filter, pause/resume inspection; distinguish display pause from network ingestion. Recommended default pauses display only, with explicit ingestion/streaming status and bounded backlog; decision Q.
- F08.05 [C] Pin messages persistently; ordinary retention and pin lifetime are distinct. Define separate finite pin budget and report when pinning cannot succeed (D); no unbounded retention loophole.
- F08.06 [C] Clear per-topic or broker-specific history; previews/destructive confirmation recommended; pin-inclusive clearing and disconnect behavior require explicit policy. Scope all reads/writes/clear operations to stable identity.
- F08.07 [D/P0] Persist history and indexes consistently; ensure partially written message/metadata cannot appear as complete after crash. Transactionally coordinate insert/evict/clear/pin operations; update/paginate search consistently, avoid stale results pointing at another profile.
- F08.08 [D/P0] Handle disk full, corrupted records, quota exceeded, write failure, load burst and process restart. Surface persistence health and gaps; do not silently switch to volatile storage or promise durable retention of unsaved data.

**Actors/preconditions:** operator chooses storage mode/limits; inbound messages or outbound operations arrive. **Workflow:** receive → sequence and record → apply per-topic/global/age budgets → update index → view/select/pin → clear or resume. **Postconditions:** data bounded, scoped and correctly marked persisted/volatile.

**Data/interactions:** immutable message bytes, metadata, retention rules, index state, pin record and usage metrics; F04/F05/F07/F09/F10/F11/F12.

**Acceptance criteria:** Given limit 50 and 60 records on one topic, ordinary results are records 11–60. Given simultaneous events and a clear, then final stored set follows a deterministic operation ordering with no dangling index entries. Given disk failure, show unpersisted status and bound memory. Given pin quota reached, fail pin explicitly. Given restart with persistent mode, valid records persist and damaged/incomplete writes are quarantined or reported.

**Gaps:** default/global limits (count and bytes), retention duration, pinned-data budget, encryption at rest policy and pause semantics. No fixed table/storage technology imposed.

### F09 — Message Search and Filters [P1]

**Objective/value:** quickly find diagnostic evidence across retained data and relevant broker scopes.

- F09.01 [C] Search topic names using MQTT wildcard matching; payload content using text, restricted regular expressions and JSON property queries; combine conditions and filter by date range, QoS and direction.
- F09.02 [C] Search persisted history as well as current retained memory; support saved searches and match highlighting. Indicate selected broker scope, retained-data coverage and missing history.
- F09.03 [D] Define filter expression grammar, AND/OR semantics, date timezone/boundary treatment, text case sensitivity, regex dialect and JSON matching type rules in UX/test contract. Recommended baseline: AND between separate filter categories, explicit OR when supported; final semantics Q.
- F09.04 [D/P0] Validate wildcard/regex/JSON selectors; bound regex time, query size, result count, parser resource usage and expensive scans. No executable expressions, unsafe interpolation or unbounded search. Unknown/binary payload matching follows explicit representation mode.
- F09.05 [D] Paginate/stably sort results; cancel stale queries when filters change; do not mix scopes or treat hidden result limit as a complete result. Define snapshot vs live refresh behavior and indicate stale/evicted records.
- F09.06 [D] Save only the query configuration; protect sensitive filters and history; clearing history invalidates matching cached data according to F08.

**Actors/preconditions/postconditions:** operator with accessible selected history; query results reflect matching retained records only. **Workflow:** select scope → enter filters → validate → search/cancel → paginate/highlight → inspect/copy/export matching set → save search if desired.

**Data/interactions:** search ID, filter expression, profile scope, date limits, query generation, page cursor, matches; history/index (F08), payload parsing (F05), export (F10), state (F11).

**Acceptance criteria:** Given retained messages for factory/+/temperature, when combining a JSON value condition and topic wildcard, then only records satisfying both are returned. Given identical topics across brokers, scoped query must not include other brokers. Given pathological regex, query stops safely and app stays responsive. Given no retained records, distinguish zero results from unavailable history. Given cleared records, results do not resolve to incorrect messages.

**Gaps:** query grammar/dialect, indexes, cross-profile explicit scope, fuzzy/text options, binary matching semantics, maximum query duration.

### F10 — Export and Live File Streaming [P1]

**Objective/value:** create reliable portable evidence for analysis or integration without altering received data.

| Format | Behavior |
|---|---|
| JSON | Valid complete document with declared metadata/payload representations; atomic completion for bounded export |
| NDJSON | One complete valid JSON object per line; newline inside string is escaped; binary represented losslessly with encoding metadata |
| CSV | Quoted rows/fields; explicit safe spreadsheet mode for formula-like cells (R), without claiming transformed output is raw fidelity |
| Raw | Exact original payload bytes for a single message or explicitly scoped multi-file export; never concatenate messages ambiguously without framing |

- F10.01 [C] Export individual message, topic, branch, broker-specific set; allow date/topic/payload filters and output format/path. Snapshot bounds/representation and preview selected scope, counts where known, transformations and estimated size.
- F10.02 [C] Start/stop live filtered stream (pause behavior is Q) to user-selected file; NDJSON writes one complete record per line. Start/stop explicit; export status and errors visible. Stop finishes already accepted writes or reports incomplete work.
- F10.03 [C] Support file rotation and configurable size limits, transformation previews, interruption recovery and integrity. Rotate at complete record boundaries; handle single record larger than segment size explicitly.
- F10.04 [D/P0] Use OS-authorized destination, reject unsafe overwrite without confirmation, handle invalid path/permissions, concurrent writer conflicts, missing directory, disk space, interrupted/partially written records. Never execute imported or exported content; do not export secrets from profile storage.
- F10.05 [D] Make bounded exports publish final file only when complete (temporary file and safe replacement or equivalent). On interrupted NDJSON streaming, detect last intact record and report partial/truncated record; recover to a new file or confirmed safe append. Never claim exactly-once file delivery after crash without verifiable checkpoints.
- F10.06 [D] Bound writer queues and write latency; count written, skipped/dropped, pending and errors per stream. If disk can't keep up, use approved backpressure/stop policy plus visible loss indicators. No silent loss or unlimited buffering.
- F10.07 [D] Concurrent clear/eviction/search changes cannot silently alter a snapshot export; preserve consistent export scope or report unavailable records and incomplete result. Live export may include messages independent of history persistence only under explicit stream policy.
- F10.08 [R] Show redacted logs (never raw payload by default), optional export manifest with counts/encoding, and warnings where data may contain credentials/PII. User-authorized export is a disclosure outside UniMQ's secure local storage.

**Actors/preconditions:** operator has accessible records or an active stream and permission for chosen location. **Workflow:** select scope/filter → preview transformation → choose format/path/rotation → start → monitor → stop/complete → open result or recover. **Postconditions:** output is complete or clearly marked partial, record bytes recoverable under lossless mode.

**Data/interactions:** export/stream ID, destination, scope, format, filters, transformation, start/stop, offsets, segment/checkpoint, counts/errors; OS filesystem and F05/F08/F09/F12.

**Acceptance criteria:** Given two live messages with embedded newlines, NDJSON yields two parseable lines. Given binary record with raw/lossless output, bytes round-trip exactly. Given disk full midstream, show stopped/error/partial state and no false complete status. Given rotation limit, close segments only after complete records; report oversize records. Given restart after partial line, preserve complete lines and explicitly recover/incomplete marker. Given changing selected connection, active stream remains scoped to original selection.

**Gaps:** multi-message raw format, versioned JSON/CSV schema, transformation scope, output collision and restart resume policy, streaming acceptance guarantees and rotation naming. Source-reported streaming placeholder.

### F11 — Workspaces, Persistence and State Restoration [P1]

**Objective/value:** resume work safely following normal shutdown or unexpected interruption.

- F11.01 [C] Persist profiles, workspace configuration, application settings, subscription presets, favorites, persistent pins and history according to selected persistence mode. Save format/version and stable associations.
- F11.02 [D/P0] Store security references separately from non-secret configurations; default import/export excludes passwords, private keys and passphrases. Imported profiles are untrusted; validate schema, limits, transport, file paths and certificate/secret references. Preview mismatches and allocate safe new IDs or intentional update.
- F11.03 [C] Restore profiles, settings, workspace selection, pins and persisted history after restart; restore later queues/jobs/rules only when implemented per F15–F17. Do not restore a stale connected or acknowledged state as live.
- F11.04 [D] Separate restoration of data from automatic network connection or outbound work. Reconnect at startup only under explicitly approved/session-aware policy; never auto-publish merely because a draft/history was restored.
- F11.05 [D/P0] Atomic configuration writes and migration/version checks; recover from incomplete/corrupt writes; preserve last known valid settings where possible. Protect unrecognized future versions and avoid destructive migration.
- F11.06 [D] On deletion, resolve active connections and dependent pins/presets/history, show scope and require deliberate destructive action; orphan secrets cleaned only when no active references remain. Profile names may change but history keys do not.
- F11.07 [D] On graceful shutdown, stop new operations, close streams, complete approved bounded flush, disconnect, and persist final states. If deadline exceeded, report incomplete operations on next start. Session recovery reflects actual MQTT client/broker state.

**Actors and access:** operator, OS storage. **Workflow:** save settings/workspace → change session → restart → validate/migrate persisted data → restore local views → optional configured reconnect and subscription reconciliation. **Postconditions:** state restored or partial recovery accurately reported, no accidental outbound send.

**Data/interactions:** versioned settings, workspace references, profiles, presets, pins, history pointers, persistence status, secure references and migration metadata; F01–F10/F12.

**Acceptance criteria:** Given two profiles and pins and saved history, after restart restore both and maintain isolation. Given missing key store reference, request credentials and do not connect insecurely. Given interrupted configuration write, recover valid prior data or report failure. Given a prior connected state, restart shows disconnected/reconnecting until a new acknowledgement. Given an imported profile with embedded secret or unsafe path, reject/quarantine unsafe fields without executing them.

**Gaps:** auto-connect default, multi-window/multi-instance policy, import collision strategy, data-at-rest protection and backup/recovery/export formats.

### F12 — Connection Monitoring and Diagnostics [P1]

**Objective/value:** make connectivity, message flow and operational failures observable and actionable.

- F12.01 [C] Health dashboard per connection: actual state, endpoint, protocol/transport, TLS verification state, connect/disconnect reason, reconnect attempts, live throughput, and received/sent counts.
- F12.02 [D] Define measurement windows and units (messages/time, bytes/time, timestamp); distinguish submitted, acknowledged, inbound, dropped and persisted/exported counts. Do not infer network latency without measurement.
- F12.03 [C] Application logs and error monitoring; use structured redacted logs. Include timestamp, severity, feature/category, operation/profile reference, safe reason and correlation ID where relevant.
- F12.04 [D/P0] Never log passwords, passphrases, keys, tokens, URI secrets or raw payload by default. Treat topic strings, filters, certificate paths and broker endpoints as potentially sensitive; offer redacted diagnostics. Logs bounded by count/bytes/time.
- F12.05 [D] Show connection/queue/storage/parser/export overload, blocked operations and recovery status through local notifications/errors. Distinguish warning, retry, failure and unknown; avoid noisy repeated alerts on reconnect loops.
- F12.06 [R] User-controlled diagnostic export; preview/redact confidential material. External telemetry/crash reporting not confirmed and disabled/not introduced absent explicit product approval.

**Actors/preconditions/postconditions:** operator and locally observed metrics/errors; monitoring never changes permissions or broker state. **Workflow:** select broker/all → view metrics and events → inspect errors → resolve configuration/reconnect/storage → verify recovered state.

**Data/interactions:** safe metric counts, time windows, log event and operation IDs; all core modules. No external monitoring provider mandated.

**Acceptance criteria:** Given failed TLS validation, report trust/identity reason without secret contents. Given burst overload, show affected counts rather than pretending complete capture. Given repeated retry failures, bounded logs and visible reconnect state. Given QoS 0 sends, throughput reflects submission, not broker acknowledgements.

**Gaps:** metric windows, log retention limits, diagnostics export schema and optional reporting policy.

### F13 — Desktop Usability and Distribution [P1]

**Objective/value:** provide reliable system-native workflows across supported OS platforms.

- F13.01 [C] Support configurable themes, keyboard shortcuts and command palette; expose consistent operations (connect/disconnect, subscription, publish, search, copy/export). Validate shortcut conflicts and ensure keyboard access to essential tasks.
- F13.02 [C] Ship Windows, macOS and Linux installers; use platform file pickers, secure storage, clipboard and filesystem conventions. Declare supported OS versions and CPU architectures before release.
- F13.03 [D] Clear focus, accessible labels, keyboard navigation, contrast and readable status independent of color. Avoid accidental publish on generic shortcut; do not bind destructive actions without clear handling.
- F13.04 [D/P0] Installation/update packaging must protect application integrity; verify signed/distributed artifacts according to platform/approved channel. Updates/migrations must not silently remove user data or weaken TLS defaults. Update mechanism itself is Q, not an assumed online service.
- F13.05 [D] Recover safely from OS sleep/resume, network change, permission denial, file relocation, storage service unavailable and process close; show actionable errors.
- F13.06 [R] Test accessibility and platform compatibility on supported versions and scales; support safe restore defaults without deleting profiles or history unless explicit.

**Actors/preconditions:** OS user with installation/file access; app installed on supported platform. **Workflow:** install → launch → set preferences/shortcuts → execute core actions → shutdown/relaunch. **Postconditions:** state persists and operations remain platform-correct.

**Data/interactions:** settings, shortcut map, install version, OS file/clipboard/credential APIs; F02/F11/F12.

**Acceptance criteria:** Given unsupported/unavailable clipboard/file access, show recoverable error. Given conflicting shortcut, report conflict rather than trigger wrong operation. Given system sleep and network loss, recover connection state using F01. Given package installation for each supported OS, smoke-test secure connection, publish, persistence, search and export.

**Gaps:** supported Windows/macOS/Linux versions and architectures, package types, signing and distribution/update channels, accessibility targets.

## 6. Future Product Features (Not Core Release Gates)

These features are confirmed as planned, but detailed business policies are not approved. Proposed specifications here are limited to the described end-to-end outcomes and essential safety. Fully define them before implementation; do not launch them as demo-only functionality or assume durability/exactly-once guarantees.

### F14 — Embedded MQTT Broker [P2 / L]

**Objective/value:** run a local broker for development and troubleshooting with external MQTT clients. **Actors:** local operator, external clients; broker-side permissions mandatory for supported exposure model. **Preconditions:** supported local host and available port, validated listener/security settings. **Postconditions:** broker state and connected client/message activity observable.

- F14.01 [L] Start/stop local broker and expose configured endpoint/status; allow external clients to connect and exchange messages.
- F14.02 [D] Default to local-only binding as recommended safe baseline; explicit opt-in for non-loopback listeners; do not expose anonymous network-facing broker without approved policy. TLS/authentication/ACL support required for approved remote exposure.
- F14.03 [D] Validate listener address/port, conflicts and certificate configuration; bound clients, packet size, resources and logs; stop safely and surface connection disconnection.
- F14.04 [Q] Protocol versions, session/retain persistence, authentication/ACL model, network exposure, TLS certificate provisioning, broker configuration and durability policy.

**Workflow:** configure listener → validate/start → connect external client → publish/subscribe → observe → stop. **Data/interactions:** broker instance/listener ID, client identities, sessions, status/metrics; F01/F02/F12 and external MQTT clients. **Acceptance:** given valid local listener, two test clients exchange messages; occupied port fails without damaging other service; unauthorized remote binding is blocked under accepted security policy; stop accurately updates state.

**Dependencies/risks:** protocol-conformant broker implementation, isolation from outbound client, network exposure, certificate handling and local resource exhaustion.

### F15 — Message Queues [P2 / L]

**Objective/value:** inspect messages enqueued by conditional routes; support future asynchronous routing. **Actors:** local operator and rule engine; permissions follow local service policy. **Preconditions:** approved queue configuration and matching rule; **postconditions:** routed message entry visible or explicit enqueue failure.

- F15.01 [L] Manage queue identities, view queue state and inspect enqueued message and routing context.
- F15.02 [D] Enqueue with stable queue/entry identity, source broker/topic, exact payload and metadata, insertion status and error. Bound depth and bytes; surface full/unavailable queues with approved backpressure/failure policy.
- F15.03 [R] Provide safe pause/resume or clear with explicit confirmation, if queue consumption is supported. Queue state restoration required by later-workflow source only after durability policy agreed.
- F15.04 [Q] FIFO/ordering, durability, TTL, retry, acknowledgment, duplicate handling, consumer operations, dequeue semantics, dead-letter/requeue and deletion policy. No external queue protocol or delivery guarantee assumed.

**Workflow:** configure queue → route eligible MQTT message → atomic enqueue outcome → inspect → future consume/ack according to approved policy. **Data/interactions:** queue ID, source message reference/bytes, entry ID and state; F16/F08/F11/F12.

**Acceptance:** given a valid rule and available queue, one routing attempt records the enqueue outcome and message; full queue shows failure/backpressure as approved; restart restores only data declared durable; clearing queue A cannot affect B.

**Risks:** duplicate enqueue on retry, unbounded storage, unclear consumption/durability guarantees.

### F16 — Conditional Rule Engine [P2 / L]

**Objective/value:** route MQTT messages matching topic and payload conditions into queues. **Actors:** local operator configures routes; rule engine evaluates observed messages. **Preconditions:** valid source/target and rule enabled; **postconditions:** matched route recorded with action outcome.

- F16.01 [L] Create/edit/enable/disable rules matching topic filters and payload conditions; supported confirmed action is enqueue to a configured queue.
- F16.02 [D] Validate rule expression without executing arbitrary code; apply bounded evaluation, per-profile source scope, explicit target queue, version and deterministic rule evaluation ordering. Nonmatching/parse-failed data follows approved handling; no silent match.
- F16.03 [D] Record route attempt and outcome; prevent stale rule revision from acting on the wrong destination. Bound retries and prevent unapproved recursive routing.
- F16.04 [Q] Multiple matches/order, predicates and expression language, failure/retry behavior, transactional relationship to history and queues, duplicate/idempotency policy, future action types.

**Workflow:** create rule → validate/test match against sample (R) → enable → receive message → evaluate → match and enqueue → record/inspect or explicit failure. **Data/interactions:** rule ID/revision, source scope, predicates, target queue, evaluation/route results; F03/F05/F09/F15/F11/F12.

**Acceptance:** given rule for topic and payload, only matching messages are routed; malformed rule cannot enable; missing/full queue yields visible failure; disabled rule does not initiate new actions; another profile's messages are not matched by scoped rule.

**Risks:** unsafe expressions, duplicate processing, ambiguous active rule changes and unbounded fan-out.

### F17 — Delayed and Scheduled Publishing [P2 / L]

**Objective/value:** schedule a publish for later execution and inspect result. **Actors:** local operator and local scheduler. **Preconditions:** approved schedule, stable target, payload/properties, available local service at execution. **Postconditions:** job has actual execution status; receipt remains independent.

- F17.01 [L] Create/view/cancel a delayed or scheduled MQTT publish using validated target, payload, QoS and properties; track execution completion/error and independently observed receipt.
- F17.02 [D] Store immutable job intent, target profile/revision policy, scheduled instant/timezone and job status. Validate at scheduling and again at execution; do not send to active UI selection.
- F17.03 [D] Coordinate job claims and cancellation; differentiate canceled before submission, in-progress, completed/acknowledged as applicable, failed and unknown outcome. Do not blindly retry uncertain sends.
- F17.04 [Q] One-time vs recurring schedules, time-zone/DST rules, offline application behavior, missed jobs, expiry, retries, restart persistence, credential-unavailable behavior, job cancellation race and maximum concurrency. Background/always-on service not confirmed.

**Workflow:** define schedule → validate/save → wait with visible status → claim due job → check target and connectivity → use F07 publish → track status/results → cancel before submission or inspect. **Data/interactions:** job ID, schedule/data, target, claim state, publish operation and logs; F01/F02/F07/F11/F12.

**Acceptance:** given scheduled target A and UI currently B, execution only targets A. Given cancel before claim/submission, it does not publish. Given unavailable broker, record failure or approved retry policy; do not claim success. Given app not running, apply explicitly approved missed-job policy rather than promise execution.

**Risks:** duplicate or stale execution, app shutdown, clock changes, unclear delivery guarantee.

## 7. End-to-End Business Workflows and Release Acceptance

These preserve all nine source workflows. E2E tests should use controlled brokers and independent clients where appropriate, not UI-only mocks. Expected acknowledgement depends on MQTT protocol and QoS; observed receipt must come from a real subscription.

| ID | Workflow | Given / When / Then | Priority / dependencies |
|---|---|---|---|
| E2E-01 | Connect, subscribe and publish | Given a saved valid profile and authorized test broker, when connect, subscribe to test/# with accepted QoS, and publish to test/sample, then connected status, SUBACK result, publish outcome and independently received bytes appear under correct profile | P0; F01–F07 |
| E2E-02 | Embedded broker | Given an approved local broker listener, when operator starts it, and external clients connect and exchange a test message, then messages and health are visible and stop disconnects correctly | Later P2; F14 |
| E2E-03 | Conditional routing | Given a valid rule and queue, when matching topic and payload arrive, then matching routing attempt creates inspectable queue entry or explicit failure; nonmatch does not enqueue | Later P2; F15/F16 |
| E2E-04 | Delayed publishing | Given a due job targeting a valid connected broker, when scheduler claims and executes it, then actual publish state is recorded and an external subscription can observe the message; missed/failed jobs follow approved policy | Later P2; F17/F07 |
| E2E-05 | Bounded history | Given per-topic 50 and no tighter constraint, when 60 sequential messages arrive, then ordinary history contains latest 50 and exact bytes | P1; F08 |
| E2E-06 | Live streaming | Given writable destination and active filters, when live NDJSON stream starts and messages arrive, then matching records appear as complete one-line JSON objects; stop closes stream and reports counts | P1; F10 |
| E2E-07 | Stored search | Given persisted history spanning topics/profiles, when scope, wildcard and payload query applied, then only matching retained records are returned, with pagination and no cross-profile leakage | P1; F09/F08 |
| E2E-08 | State restoration | Given saved profiles/settings/workspace/pins and persisted history, when app restarts, then data restores within approved policy; no stale connection state, unintended publish or secret leak; later durable rules/queues/jobs follow approved recovery | P1; F11; later F15–F17 |
| E2E-09 | Topic-based publishing | Given a concrete selected topic in profile A, when publish prepared and sent, then exact selected topic/profile receives message and actual status/independent receipt is observable | P0; F04/F07 |

Additional release-critical E2E variants:

- E2E-S01 [P0]: TLS/WSS over public CA; private-CA file import; mTLS client cert/key and supported PKCS#12; MQTT 3.1.1/5; invalid certificate, mismatched identity, wrong key/passphrase and unavailable secure store; no downgrade or leaked secrets.
- E2E-S02 [P0]: Concurrent A/B subscriptions, publishing, reconnecting, editing and exporting; simulate delayed events; verify isolated state and exact destinations.
- E2E-S03 [P0]: Untrusted payloads (unsafe XML/YAML, deep data, pathological regex, binary, invalid encoding) with ongoing receipt; no code execution, unexpected network/file reads or starvation beyond approved limit.
- E2E-S04 [P0]: Persistent history/export under disk-full, abrupt exit and restart; coherent recovery, no fabricated durable records or partial-as-complete status.
- E2E-S05 [P0]: Sustained and burst test load under approved memory/disk budgets; active inspection/publishing remains responsive and capacity gaps visible.
- E2E-S06 [P0]: Import/export, clipboard and diagnostic workflows; private keys, passwords and passphrases never present in default profile export or logs; message exports remain explicit user actions.
- E2E-S07 [P0]: Session-present versus clean/new-session reconnect; desired subscriptions reconcile correctly and topic aliases reset per network connection; ambiguous publish outcomes remain uncertain.
- E2E-S08 [P1]: Supported desktop platform installation, keyboard operation, secure-storage/file/clipboard permissions, sleep/resume, and shutdown recovery.

## 8. Shared Production-Grade Requirements

### 8.1 Security and privacy

| ID | Priority | Requirement |
|---|---|---|
| SEC-01 | P0 | Broker authentication/authorization authoritative; separate external permissions from local OS access. Never bypass broker ACLs or infer permission solely from previously observed topic |
| SEC-02 | P0 | Profile-specific TLS/WSS, CA file trust, mTLS, verification and fail-closed handshake; respect F02 controls |
| SEC-03 | P0 | Secret references rather than plaintext credentials in persistence; guard passwords, private keys and passphrases during import, use, deletion, export and logging; session-only or approved alternative where OS key service unavailable |
| SEC-04 | P0 | Treat MQTT topics, properties, incoming bytes, imported profiles/certificates, search expressions and local file paths as untrusted; validate input bounds and roles; prevent execution, injection, unsafe resource access and denial-of-service |
| SEC-05 | P0 | Protect local files and sensitive message history using OS access restrictions and approved local encryption policy. Encryption at rest for persisted payload/history and key-management details require decision before handling sensitive workloads |
| SEC-06 | P0 | Explicit destination and scope for publishing, copying, exports, destructive history operations and reconnect changes; no silent cross-broker operation |
| SEC-07 | P0 | Structured redacted logs and bounded diagnostic data; never send user data to external telemetry/AI/cloud services without explicit approved scope and consent |
| SEC-08 | P0 | Secure dependency/package lifecycle, vulnerability review, signed/integrity-verified distributions in supported release channels, no hardcoded secrets |
| SEC-09 | P1 | Local privacy controls: clear history/pins/settings with stated scope and consequences; physical secure deletion is not promised unless verified for specific storage/OS |
| SEC-10 | P0 | TLS controls protect transport, not application-level end-to-end confidentiality through a broker. Do not represent broker-received plaintext payloads as E2EE |

### 8.2 Reliability, data integrity and concurrency

| ID | Priority | Requirement |
|---|---|---|
| REL-01 | P0 | Stable profile/session/operation/message identifiers for data association; safe handling of stale asynchronous events; no shared mutable active-target state for operations in flight |
| REL-02 | P0 | Preserve original payload bytes and exact topic string. Derived representations, transformations and searches cannot overwrite raw data |
| REL-03 | P0 | Correct MQTT QoS/session/alias semantics; protocol acknowledgement distinct from local submission and independent subscriber receipt; display unknown outcomes |
| REL-04 | P0 | Serialize conflicting mutations per logical entity; safe atomic configuration writes and consistent history/index/retention changes; deterministic operation order under concurrent clear, pin, ingest and reconnect |
| REL-05 | P0 | Bounded queues/operations, timeouts, backoff, cancellation, shutdown deadline and explicit overload policy; no invisible message loss or unbounded retries |
| REL-06 | P0 | Isolate parser, export, persistence and search errors from MQTT connection processing where feasible; expose degraded states. Disk errors, credential failure and untrusted files must not crash the application |
| REL-07 | P1 | Recover last consistent local settings/state, explicitly report partial or failed recovery; do not automatically claim successful replay of unknown publishes/jobs |
| REL-08 | P1 | Operational metrics and audit trace for important commands/outcomes; local diagnostic logs are not guaranteed immutable compliance audit records |
| REL-09 | P0 | All security-sensitive transitions and errors are testable and traceable through non-secret identifiers and reason categories |

### 8.3 Performance and scalability

Support multiple brokers, large/deep topic hierarchies, burst/sustained traffic, large retained histories, structured payload rendering and simultaneous file streaming without blocking interactive operations. Use incremental processing/rendering, efficient search and bounded buffering as functional outcomes, not prescribed implementation frameworks.

| Metric / budget | Release validation |
|---|---|
| Simultaneous connected brokers | Approved minimum N and realistic transport mix; test concurrent operations and isolation |
| Sustained and burst message throughput | Specify rates, duration, payload distribution, QoS and broker capabilities; record ingestion/display/history/export counts |
| Interactive responsiveness | Measure latency for topic selection, filtering, rendering and publish input under representative load; set p95 target |
| Memory budget | Measure baseline and peak RSS across agreed workload; ensure bounded growth under prolonged stream |
| Disk/history budget | Verify byte/count/age limits including indexes, pins, logs and temporary files; define quotas and reserve space for recovery |
| Parser limits | Max payload size, depth, nodes and evaluation time per supported format |
| Search limits | Query time/complexity, result pagination, timeout/cancel and large-history performance |
| Streaming budgets | Writer queue capacity, sustainable write rate, segment size, flush/recovery policy and loss accounting |
| Reconnect/shutdown | Test policy-specific retry spacing, cancel/timeout, graceful shutdown and recovery deadline |

All limits, workload profiles and measurable acceptance targets are TBD pending owner approval and environment benchmarks. Until baseline is accepted, the product is not performance-certified. Do not confuse MQTT protocol maximums with safe desktop application resource limits.

### 8.4 Monitoring and operations

- Local operator notifications for connection failure, certificate issue, broker rejection, publish unknown, export interruption, history write/storage quota and overload.
- Separate metrics for inbound observations, sent submissions, positive/negative acknowledgements, persisted records, skipped records, stream writes and dropped/unknown work.
- Log safe correlation/context for connect/import/delete/clear/publish/export/restore transitions and outcomes; redact secrets and potentially sensitive data.
- Graceful lifecycle: create, run, pause display when configured, stop/close, restore; handle abrupt exit and recovery.
- Define runbook for trust rotation, incorrect client ID, network failures, disk-full, corrupted local state, key-store loss and app upgrade. No external operations service mandated.

### 8.5 Maintainability and verification

- Maintain consistent feature boundaries, shared validation, strict contracts, type-safe interactions, centralized error handling and modular event-driven behavior; follow source's SOLID/DRY/KISS/YAGNI intent without imposing a specific stack.
- Unit tests for validators, parsers, matching, retention and state transitions; protocol integration tests for MQTT/TLS/WS/WSS; E2E tests §7; security abuse tests; fault injection, load, platform and migration tests.
- No mock-only production paths, silent placeholders or feature claims without verified operation. Test against controlled compliant brokers and approved broker compatibility targets.
- Review third-party licenses, updates and security advisories. Acceptance criteria must link to issue/test/evidence records in delivery lifecycle.

## 9. Product Data and System Interaction Contracts

These are logical data requirements only; they do not define physical schemas, tables or an external API.

| Logical entity | Essential data and relationships |
|---|---|
| Broker profile | Stable ID, display name, version, endpoint, protocol/transport, client ID, timeouts/reconnect/session options, secure references, trust config |
| Certificate reference | Profile-scoped reference, role, fingerprint, validity and non-secret metadata; protected key/passphrase reference separate |
| Connection instance | Profile ID, generation, negotiated protocol/capabilities, client ID, current/previous state, timing and errors |
| Subscription | Profile/session context, filter, options, requested/granted QoS, desired/ack state, revision |
| Topic node | Profile ID, exact path, parent relationship, observed state, counters/latest available message reference |
| Message observation | Local stable ID, profile/context, exact topic, bytes, observation sequence/time, direction, QoS/retain, metadata, outcome linkage where known |
| Publish operation | Immutable intended profile/topic/bytes/properties, request time, correlation and result/uncertainty |
| Pin/preset/search | Stable ID, profile/workspace reference where applicable, selected message/topic/query and configuration; bounded lifetime |
| Workspace/settings | Version, references to chosen profiles/views/configuration and preference metadata |
| Export/stream | Operation ID, filter/scope, format/encoding, destination, checkpoint/segments, written/failed/pending counts and state |
| Log/metric event | Local event time, safe context/correlation, category, status, non-secret counts/reason |
| Later broker/queue/rule/job | Stable identity, configuration/revision, lifecycle and processing outcomes, durability/authorization according to approved later policies |

### 9.1 Conceptual interaction requirements

| Action | Inputs | Outcomes / events |
|---|---|---|
| Connect/cancel/disconnect | Profile ID, revision, request ID | Validated attempt, state, negotiated capabilities/error; old events ignored |
| Import certificate | Profile ID, certificate role, user-selected file, secure passphrase if needed | Validated reference and safe metadata or rejection; previous configuration intact |
| Subscribe/unsubscribe | Connection generation, filters/options, request ID | Per-filter acknowledgements/granted QoS or rejection/unknown |
| Receive message | Connection-scoped protocol event | Resolve alias, assign observation ID, record metadata/bytes, notify subscribers |
| Inspect/copy | Scoped topic/message/property selector and view mode | Derived representation or validation/error; clipboard only by explicit action |
| Publish/replay | Immutable validated target and bytes, options, request ID | Submission, appropriate broker ack completion or failure/uncertainty |
| Search/export | Scope, filters, limits/format, query or operation ID | Paginated query results or file/stream outcome, cancellation or partial status |
| Restore/shutdown | Local state/version and lifecycle request | Recovered state, reported migration/flush errors; placeholders not considered success |

MQTT is the confirmed external protocol; OS services are local integrations. Internal commands/events must return an explicit result (including errors and unknown where appropriate). Public HTTP/REST APIs, cloud integrations and external notification transport are not confirmed.

## 10. Cross-Feature Dependencies

| Feature | Prerequisites | Consumed by |
|---|---|---|
| F01 Profiles/connections | F02 for secure modes; F11 for durable profiles | F03, F04, F07, F08, F10, F12, F17 |
| F02 TLS/auth | OS secure storage, file selection, TLS stack | F01, F11, F12, F14, F17 |
| F03 Subscriptions | F01/F02 | F04, F05, F08, F16 |
| F04 Topic tree | F01/F03; F08 for retained history | F05/F06/F07/F09/F10 |
| F05 Payload inspection | Raw message events or F08 | F06, F07, F09, F10, F16 |
| F06 Copy | F04/F05, OS clipboard | Operator workflows |
| F07 Publishing | F01/F02, F04/F05 for optional selection/replay | F08, F12, F17 |
| F08 History | F01/F03/F07, F11 for durable storage | F04/F05/F09/F10/F11 |
| F09 Search | F08/F05 | F10, saved searches |
| F10 Export/stream | F03/F05/F08/F09 according to mode, OS filesystem | F12, operator evidence |
| F11 Persistence | OS storage and secure references, feature state contracts | All local stateful modules |
| F12 Monitoring | All event-producing features | Operator troubleshooting/release verification |
| F13 Desktop | OS platform services | All core capabilities |
| F14 Embedded broker | Approved broker/security policies | Local and external MQTT clients |
| F15 Queues | Approved storage/processing policies | F16, later recovery |
| F16 Rules | F03/F05/F15 | Queue workflows |
| F17 Jobs | F01/F02/F07/F11 | Scheduled publishing |

The mutual association of connection/security/persistence is a dependency boundary, not a mandatory implementation cycle. Define their contracts early.

## 11. Delivery Priorities and Readiness Gates

| Stage | Focus | Exit conditions |
|---|---|---|
| 0 — Foundation [P0] | Profile identity/connection state, validation, TLS and CA trust, mTLS, secret handling, bounded event processing and error contracts | E2E-S01/S02 plus connection-state, certificate and redaction tests pass |
| 1 — Core MQTT [P0] | Subscriptions, topic tree, safe payload inspection, copy, publish/replay | E2E-01/09, S03/S07 pass; real broker send/receive, no mock production functionality |
| 2 — Complete core product [P1] | History, search, file export/streaming, persistent settings/workspaces, monitoring and desktop support | E2E-05/06/07/08 and S04–S08 pass with approved budgets/platforms |
| 3 — Enhancements [P2] | Consider optional enhancements to core diff/schema tooling and later embedded broker after policies approved | Product owner approval and feature-specific tests |
| 4 — Later service capabilities [P2/P3] | Queue, rule and scheduler workflows once delivery, access and persistence policies settled; optional advanced future work | E2E-02/03/04; reliable recovery and scoped permissions |

No schedule, effort, capacity or commercial release date is assumed. The core release includes confirmed P0/P1 functions; explicit owner agreement is required for any phased deferral of confirmed functionality. Future feature grouping does not alter source-reported phase numbering.

### 11.1 Source-reported implementation gaps (unverified)

| Source workflow | Reported condition | Required response |
|---|---|---|
| Connect and publish | Save & Connect may target wrong profile; Publish panel unwired | F01/F07 stable-target regression and real publishing |
| Topic-based publishing | Topic selection exists; publishing unwired | Complete F04/F07 and verify E2E-09 |
| History | Global in-memory buffer only | Implement per-topic+global bound and approved persistence |
| Live streaming | Placeholder | Implement F10 lifecycle and integrity tests |
| Stored search | Placeholder | Implement F09 against retained persistent store |
| State restore | Profiles and history held in memory | Implement F11 safe persistence/restoration |
| Embedded broker, routing, delayed jobs | Planned | Implement only after later scope decisions |

These are statements from the supplied requirements, not independently inspected source code or a current implementation audit.

### 11.2 Release quality gates

- [ ] Product owner accepts core scope, priority and outstanding product decisions; any recommendations adopted or deferred explicitly.
- [ ] Supported protocol, cross-platform compatibility and TLS/certificate format matrix tested, including CA file import, private CA and mTLS.
- [ ] P0/P1 requirements and relevant end-to-end workflows trace to passing test evidence; defects triaged with no unresolved release-blocking issue.
- [ ] Security review of broker authorization boundaries, TLS, secure storage, untrusted data, import/export, dependency and packaging controls completed.
- [ ] Data fidelity, concurrent-operation isolation, retention, crash/disk recovery and redaction tests pass.
- [ ] Performance budgets approved and met on defined hardware/load; overload and loss behavior verified.
- [ ] Package integrity, installation, upgrade/migration and OS-specific recovery verified.
- [ ] User help documents certificate-file selection and troubleshooting, session/ack semantics, history/storage limits and export recovery.
- [ ] Later features excluded from core readiness claims until their requirements and tests are complete.

## 12. Risks, Clarifications and Recommendations

### 12.1 Critical business and technical risks

| Risk | Severity | Treatment |
|---|---|---|
| Cross-profile publish or data leakage | Critical | Immutable target identity, generation-bound operations, concurrent E2E tests |
| TLS disabled or wrong CA/host verification | Critical | Secure default, explicit trust selection, negative handshake tests, no downgrade |
| Secret exposed in local profile/export/log | Critical | OS storage, references, redaction, import/export review, secure fallback |
| Malicious payload/query/certificate import | Critical | Bounded safe parser, expression validation, inert rendering, file validation |
| False delivery/completion guarantee | High | QoS-aware state and unknown outcome; independent receipt separately tracked |
| Unbounded memory/disk, history or pins | High | Approved count/byte/time limits, queue bounds, overload accounting |
| Partial/corrupt exports or lost persisted records | High | Consistent writes/checkpoints, explicit partial status and recovery checks |
| Session restore duplicates/stale subscriptions | High | Protocol reconciliation and generation checks; no blind resubscription |
| New broker/rule/queue/job feature unsafe defaults | High | Later policy gates, local-only recommendation, explicit permissions and bounded execution |
| Cross-platform crypto/key-store differences | High | Validate actual supported TLS/cert encodings and secure-storage availability on each supported platform |

### 12.2 Decisions requiring confirmation

| ID | Area | Question / recommended starting point | Blocks |
|---|---|---|---|
| Q01 | TLS trust | System-only or custom-only selectable trust; combined trust optional? Keep chain and identity verification enabled; no bypass unless specifically reviewed | F02 security acceptance |
| Q02 | Certificates | Required encodings/container compatibility, CA bundles, private/self-issued certificate trust, revocation checks and warning lead time | F02 compatibility |
| Q03 | Secret/local data protection | Session-only fallback when secure store unavailable; payload-history encryption at rest, local encryption recovery and deletion policy | F02/F08/F11 |
| Q04 | Session | Default clean/session-expiry policy, stable client IDs, startup reconnect, retry limits and shared-subscription support | F01/F03/F11 |
| Q05 | Capacity | Supported brokers, load, payload size, topic nodes/depth, inflight count, memory/disk, pin and log quotas | F01–F12 sizing/release |
| Q06 | History | Default in-memory/persistent mode, per-topic/global and age/byte limits, pinned-data retention, clear semantics and pause display vs capture | F08/F11 |
| Q07 | Parsing | Encoding list, supported formats compatibility, JSON duplicate-key/precision view, YAML/CSV options, JSON schema dialect, diff strategy | F05/F06 |
| Q08 | Query | Regex/JSONPath dialect, query grammar, text sensitivity, date boundaries, cross-profile behavior and search snapshot semantics | F06/F09 |
| Q09 | Publishing | MQTT 5 property matrix/negotiated limits, template variables, replay/retained-clear confirmation, offline publish (recommend disabled until explicitly scoped) | F07 |
| Q10 | Export | Versioned output schemas, raw multi-message behavior, file overwrite/rotation naming, transformation options, restart checkpoints and writer overload policy | F10 |
| Q11 | Workspace | Import merge policy, active edit/delete behavior, backup/migration, multi-instance concurrency and draft handling | F01/F04/F11 |
| Q12 | Compatibility/distribution | OS versions/architecture, packaging, supported broker compatibility matrix, update/signing channels, accessibility and performance targets | F12/F13, release |
| Q13 | Embedded broker | Listener exposure, authentication/ACL, protocol and durability, certificate provisioning | F14 later |
| Q14 | Queue/rules | Queue ordering/delivery/durability/retry/consumer policy; rule grammar, multiple matches and idempotency | F15/F16 later |
| Q15 | Jobs | Recurrence, timezone, missed jobs/offline behavior, retries, startup recovery and cancellation semantics | F17 later |

### 12.3 Recommendations for approval

1. Treat TLS certificate verification, CA certificate-file import, broker profile isolation and secure storage as P0 architecture/release gates.
2. Use a real MQTT connection/subscribe/publish integration test first; eliminate source-reported wrong-profile and unwired publish issues before adding enhancements.
3. Define a common immutable MQTT message representation with exact bytes and protocol metadata; share validated topic/filter and identity semantics across search/route/copy/export.
4. Design bounded history and a consistent local persistence contract before adding query, rotation and recovery capabilities; decide limits based on measured workloads.
5. Keep broker/rule/queue/job functionality later and explicitly scoped until security, durability and scheduler policies are approved.
6. Maintain requirement-to-test traceability and approve all open decisions before declaring production readiness.

## 13. References and Status

- Product source: UniMQ_Requirements(1).md (supplied product requirements and reported source summaries).
- User clarification: TLS encryption and CA certificate-file support must be included in the feature requirements.
- [OASIS MQTT Version 3.1.1](https://docs.oasis-open.org/mqtt/mqtt/v3.1.1/mqtt-v3.1.1.html) — topic filters, framing, sessions, acknowledgements and QoS.
- [OASIS MQTT Version 5.0](https://docs.oasis-open.org/mqtt/mqtt/v5.0/mqtt-v5.0.html) — MQTT 5 properties, sessions, reason codes, limits and topic aliases.
- [IETF RFC 9325 — TLS/DTLS security recommendations](https://www.rfc-editor.org/rfc/rfc9325.html) — secure TLS usage baseline.
- [IETF RFC 9525 — Service Identity in TLS](https://www.rfc-editor.org/rfc/rfc9525.html) — identity verification.
- [OWASP XML External Entity Prevention](https://cheatsheetseries.owasp.org/cheatsheets/XML_External_Entity_Prevention_Cheat_Sheet) — safe processing of untrusted XML.

**Final status:** Structured production-grade requirement baseline, not a claim of implemented or certified software. Confirmed scope, derived security/correctness behavior, proposed improvements and unresolved decisions are distinguished throughout the document. No application layout, directory structure or unapproved technology stack is included.
