# UniMQ technology stack

The repository currently runs a Node.js-hosted Next.js application in `unimq-app/`. Its Hono API manages live MQTT.js connections and a local SQLite database initialized from SQL. The web workbench uses dynamic App Router pages and shared CSS design tokens. Tauri desktop packaging and encrypted persistence remain release targets.

Product decisions Q01–Q15 retain their approval status. [UniMQ PRD v1.0](UniMQ_PRD_v1.0.md) · [System Architecture v1.0](UniMQ_System_Architecture_v1.0.md) · [Design specification](DESIGN.md)

## Current implementation

Package versions below are from the npm lockfile. [Package manifest](../unimq-app/package.json) · [npm lockfile](../unimq-app/package-lock.json)

| Layer | Current stack | Implemented behavior |
| --- | --- | --- |
| Runtime and framework | Node.js 24 or newer, npm, Next.js 16.5.1 App Router, React and React DOM 19.3.1, strict TypeScript 5.9.3 | Next.js renders the UI and serves the API on its Node.js runtime. |
| UI | Tailwind CSS 4.3.5 with PostCSS, shadcn 4.24.1, Base UI 1.10.0, Lucide 1.95.0, next-themes 0.4.6 | Responsive light and dark UI with Inter and Geist Mono loaded through `next/font`. |
| Workbench | Dynamic Next.js pages, React state, MQTT.js | Workbench, Connections, History & Search, Exports, Diagnostics, and Settings operate on live profile-scoped broker data and saved SQLite state. |
| API | Hono 5.0.5 in a Next.js App Router Route Handler | Readiness, profiles, connections, subscriptions, topics, publish, history, exports, settings, and diagnostics. |
| Database | SQLite via `better-sqlite3` 13.2.0 and Drizzle ORM 0.45.4 | The server uses a local, unencrypted SQLite file. Drizzle maps `schema_migrations` and queries the SQLite catalog. The versioned SQL file owns table definitions, constraints, indexes, triggers, and seed data. |
| Verification | Node.js test runner, Hono CLI 1.0.1, ESLint 10.17.0, Prettier 3.10.3 | Database tests check initialization, existing-data preservation, and readiness responses. |

### Local configuration and commands

Run these commands from the repository root. [Application README](../unimq-app/README.md)

```bash
cd unimq-app
npm ci
npm run db:init
npm run dev
```

- `UNIMQ_DB_PATH` in `unimq-app/.env.local` selects the SQLite file. Relative paths resolve from the app working directory. The default is `unimq-app/.data/unimq.sqlite`. Setting `DATABASE_URL` alone leaves the default in use.
- `npm run db:init` applies migration 001 to a fresh file. A repeat run verifies the schema identity, migration record, integrity, and foreign keys while preserving existing data. [Database initializer](../unimq-app/server/migrate.ts) · [Migration 001](../unimq-app/app/database/UniMQ_Schema_v1.0.sql)
- `GET /api/health` opens the existing file read-only. HTTP `200` includes `status`, `database`, `schemaVersion`, and an alphabetized `tables` list of application table names. The initialized v1 schema has 71 application tables. HTTP `503` reports an unavailable database. Both responses use `Cache-Control: no-store`. [Hono route](../unimq-app/server/api.ts) · [Database adapter](../unimq-app/server/database.ts)
- Use `npm run db:test`, `npm run typecheck`, and `npm run lint` for local checks. Use `npm run build` followed by `npm run start` to run the server build.

## 1. Deployment model

The production design calls for a **local-first Tauri desktop app** and a **static HTTPS web app**. Both are intended to reuse the React interface and typed feature contracts. Desktop owns the complete F01–F13 workflow. Web performs direct WSS broker operations within browser limits. The web host serves assets and never receives broker credentials or payloads. This design requires no hosted MQTT gateway, user accounts, cloud sync, or shared storage service. Desktop retains the single-owner operating model in the system architecture.

The application currently builds for the Next.js Node.js runtime. A static renderer build for Tauri or for the browser must place Node-only Hono and SQLite code outside the static build boundary.

```mermaid
flowchart LR
    subgraph Desktop
        UI[Bundled Next.js interface] -->|Typed Tauri commands| Core[Rust application core]
        Core -->|Bounded event batches| UI
        Core --> Store[(Encrypted SQLite)]
        Core --> Vault[OS credential vault]
        Core --> Files[User-selected export files]
    end
    subgraph Web
        Host[Static HTTPS host] --> Browser[Browser interface]
        Browser --> Worker[Browser MQTT worker]
    end
    Core <-->|MQTT TCP, TLS, WS or WSS| Broker[External broker]
    Worker <-->|MQTT over WSS| Broker
```

| Capability | Desktop | Web baseline |
| --- | --- | --- |
| Broker transports | MQTT 3.1.1 and 5.0 over TCP, TLS, WS, and WSS. Plaintext requires explicit per-profile selection and warning. | MQTT 3.1.1 and 5.0 over WSS on approved origins. The broker must accept the site's WebSocket Origin and `mqtt` subprotocol. TLS trust follows browser policy. |
| Broker credentials | OS vault-backed or consented session-only references. Supports custom CA trust and imported mTLS identities after format and transport qualification. | Session-memory credentials. The app does not import CA files or select private keys. |
| MQTT workbench | Multiple connections with independent state, subscriptions, hierarchical topics, payload inspection, copy, publish, replay, and search. | The same UI patterns with bounded session history, search, and replay. Browser throttling, navigation, or tab close can end capture. |
| Local state | Encrypted profiles, workspaces, history, pins, search presets, diagnostics, and preferences. | Preferences, such as theme, may persist locally. Broker profiles, credentials, payloads, and session history stay in memory. |
| Exports | Native file selection, snapshots, and recoverable live streams with rotation. | Bounded, user-initiated snapshot downloads. No dependency on a browser-specific file API for core workflows. |
| Optional modules | Embedded broker, queues, conditional rules, and scheduler remain gated F14–F17. | Desktop-only modules stay hidden or explain their availability in the desktop app. |

A browser TLS connection cannot take a per-profile CA or private key through the WebSocket constructor. The browser WebSocket API also has no receive backpressure. Browser session quotas and an explicit disconnect-on-overload policy protect application-owned memory, with a visible capture-gap indicator. Desktop is the supported path for continuous capture. [MQTT.js browser support](https://github.com/mqttjs/MQTT.js) · [WebSocket API](https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API)

## 2. Selected stack

| Layer | Production selection | Responsibility |
| --- | --- | --- |
| Desktop shell | Tauri 2, Wry system WebView, Rust stable and Cargo | Bundle and serve local UI assets. Run the application core, enforce scoped IPC, and integrate platform dialogs, clipboard, and lifecycle. |
| Shared UI | Next.js App Router static export, React, strict TypeScript, Tailwind CSS 4, shadcn/Base UI, Lucide, next-themes | Reuse the current interface and visual primitives. Keep static routes, bundle fonts locally, and verify direct navigation, refresh, assets, and CSP after packaging. Next.js runs at build time and for development. |
| Presentation state | Zustand, existing headless tree primitives, TanStack Virtual upon qualification | Keep UI selection and paged read models in the renderer. Virtualize large topic and message lists. Desktop connection and history truth live in Rust. |
| Native core | Tokio, Serde, Rust domain types, and `tracing` | Run per-profile sessions and bounded workers. Own validation, command receipts, error taxonomy, diagnostics, and graceful shutdown. Pin toolchain and MSRV in CI after platform qualification. |
| Native MQTT and TLS | `rumqttc` adapters for 3.1.1 and 5.0, Rustls with one explicitly selected provider, OS root loading through `rustls-native-certs` | Validate all four transports, MQTT reason codes and ACK correlation, session behavior, WSS paths, hostname/IP verification, and custom trust/mTLS. Use established parsers for certificate import. |
| Browser MQTT | MQTT.js 5 browser bundle in a dedicated Web Worker | Own direct WSS sessions and bounded history. Use typed `postMessage` commands and compact event batches. Separate browser code from Tauri bindings at build time. |
| Encrypted persistence | `rusqlite` with a qualified SQLCipher build, starting with `bundled-sqlcipher-vendored-openssl` | Own migrations, prepared queries, transaction boundaries, backup, and integrity checks. Verify the exact SQLite core and crypto dependency versions in each distributed binary. |
| Secret storage | `keyring-core` with explicit macOS Keychain, Windows Credential Manager, and Linux Secret Service backends | Keep database keys and small secrets behind OS access controls. Use an approved authenticated-encryption library for protected blobs when platform item limits require one, with the wrapping key in the vault. |
| Payload tools | Rust `serde_json`, `quick-xml`, `csv`, a qualified maintained YAML parser, `regex`, and a qualified JSONPath implementation | Parse on bounded workers, preserve canonical bytes, reject external entities and unsafe transforms, and return safe read models. Browser parsing uses worker-local decoders with shared fixtures and a lossless raw fallback. |
| Build and verification | npm lockfile, Cargo lockfile, ESLint, Prettier, rustfmt, Clippy, Vitest, Playwright, Cargo tests and native package smoke tests | Lock production dependencies after compatibility, license, and security review. Run reproducible frontend, native, database, and protocol gates. |

Release pins require a supported Node.js LTS, a pinned Rust toolchain, and reviewed npm and Cargo lockfiles. The target desktop build points Tauri `frontendDist` at the static export and packages the renderer with the native binary. Verify the root document and every supported route before distribution. [Tauri Next.js integration](https://v2.tauri.app/start/frontend/nextjs/) · [Next.js static exports](https://nextjs.org/docs/app/guides/static-exports) · [rumqttc transports](https://docs.rs/rumqttc/latest/rumqttc/enum.Transport.html) · [rumqttc v5](https://docs.rs/rumqttc/latest/rumqttc/v5/index.html) · [rusqlite features](https://docs.rs/crate/rusqlite/latest/features) · [Rust Keyring guidance](https://docs.rs/keyring/latest/keyring/)

## 3. Native runtime and shared contracts

- Define a versioned command and event contract around feature actions such as profile save/connect, subscribe, publish, history query, and export. Use Serde in Rust and TypeScript types and runtime validation at adapter boundaries. Carry stable profile IDs, revisions, request IDs, and connection generation on scoped operations. Represent 64-bit sequence and cursor IDs losslessly on the JS boundary, for example as decimal strings.
- Resolve the configured profile in the core and capture its revision and generation before side effects. Save & Connect uses the saved ID. Serialize conflicting commands per profile, discard stale callbacks, and reuse no retired connection handle. Use one actor and MQTT event loop per live profile with bounded resources and independent cancellation.
- Confirm connection on CONNACK and subscription on SUBACK or UNSUBACK. Respect negotiated MQTT limits and session-present behavior before restoring subscriptions. Track QoS 0 send, QoS 1/2 acknowledgement, independent receipt, and unknown outcomes separately. Reconnect uses bounded exponential backoff with jitter. An ambiguous send is never retried automatically as a new publish.
- Ingest raw bytes once and attach immutable identity and metadata. Allocate byte capacity before enqueueing. Keep protocol control traffic independent from payload parse, history, export, and UI lanes. Use generation-scoped deltas and paged snapshot resync so coalesced UI updates do not affect what is persisted. Carry binary data through bounded transfers and verify byte fidelity end to end.
- Keep direct network, SQL, keychain, and file access in Rust. The browser implements the web capability subset through its worker. Drive menus and controls from explicit capabilities and share validation fixtures for exact MQTT topic/filter grammar, profiles, MQTT options, and raw payloads. Preserve empty topic levels, case, and UTF-8. Build tree projections incrementally per profile from observed topics.
- Use bounded parse length, depth, nodes, and output size. Disable XML external entities and DTDs, unsafe YAML tags, remote schema resolution, and script-based transformations. Preserve exact bytes and render text as text. Apply bounded cancellable query/parse work with an isolated, terminable parser process where required by risk or timeout enforcement.
- Use native file pickers and short-lived scoped destination handles for desktop export. Persist versioned manifests, segments, and checkpoints. Validate file identity and scope before resume, handle disk-full and denied permissions explicitly, and finalize with flushed writes and atomic replacement where supported. Treat intentional user exports as plaintext disclosures unless the selected export format explicitly protects them.

## 4. SQLite and data lifecycle

[Migration 001](../unimq-app/app/database/UniMQ_Schema_v1.0.sql) is the authoritative fresh-install DDL. It uses `STRICT` tables, built-in JSON functions, profile-scoped foreign keys, generated byte lengths, indexes, triggers, and explicit schema identity. It contains its own transaction and sets `application_id` to `0x554e4d51` and `user_version` to `1`, with a matching row in `schema_migrations`. Run it once on a fresh, keyed production database. Apply later upgrades as separately reviewed forward migrations.

| Schema owner | Representative objects | Runtime obligations |
| --- | --- | --- |
| Profiles and trust | `broker_profiles`, `profile_revisions`, `profile_secret_refs`, `ca_trust_sets`, `client_identities` | Commit profile revision and scoped references atomically. Reconcile staged vault writes after crash. Store only opaque secret handles and public certificate material in the database. |
| MQTT and publish | `mqtt_sessions`, `connection_generations`, `subscription_intents`, `subscription_effective`, `publish_operations`, `publish_outcomes`, `command_receipts` | Track intent, effective state, request deduplication and outcomes separately. Treat restored sessions as historical until reconnect and broker acknowledgement. |
| Messages and history | `message_observations`, `ordinary_history`, `message_pins`, `history_*_policy`, `history_gaps` | Store raw BLOBs and metadata. Evict oldest ordinary memberships before inserting new ones within the writer transaction. Independently budget pins and reclaim payloads only after checking remaining owners. Record known gaps explicitly. |
| Queries and workspaces | `topic_nodes`, `topic_pins`, `payload_schemas`, `saved_searches`, `workspaces`, `publish_drafts`, `app_settings` | Use bound queries scoped by profile and indexed metadata. Use deterministic sequence/keyset cursors. Scan payload candidates within an explicit byte, row and time budget for text, regex and JSONPath. The supplied migration has no FTS table. Add an encrypted derived index only through a later migration if measured needs justify it. |
| Export and diagnostics | `export_operations`, `export_segments`, `export_checkpoints`, `diagnostic_events`, `metric_buckets`, `recovery_incidents` | Commit only safe metadata and truthful progress. Bound logs, checkpoints and diagnostic data. Keep payloads and credentials out of diagnostic records. |
| Limits and later modules | `resource_policy`, `resource_usage`, `auxiliary_budgets`, `auxiliary_usage`, `feature_gates` | Enforce logical quotas and independent physical disk budgets. Keep embedded broker, queues, rules, scheduler, and remote listener disabled until their acceptance gates pass. |

**Opening and migration.** Acquire exclusive ownership of the data directory per OS user. Fetch a cryptographically random per-store key through the native vault. Key and verify every connection before schema access. Reject an unavailable key, unexpected schema, or damaged store while preserving its files. Apply and verify per-connection `foreign_keys=ON`, `trusted_schema=OFF`, `recursive_triggers=ON`, `busy_timeout=5000`, `synchronous=FULL`, and `temp_store=MEMORY` as required by the schema and connection role. Disable extension loading. Use a dedicated writer thread, short batches, bounded readers, and cancellation for stale snapshots. Enable WAL outside the migration transaction only after the encrypted engine and supported local volumes pass qualification. Require a bundled SQLite core with the upstream WAL-reset fix or a verified backport. Coordinate checkpoints through the writer and monitor readers, checkpoint lag, and physical size. [SQLite PRAGMAs](https://www.sqlite.org/pragma.html) · [SQLite WAL-reset fix](https://sqlite.org/wal.html#the_wal_reset_bug)

**Encryption and recovery.** Verify the packaged codec and SQLite core versions, wrong-key rejection, payload confidentiality in DB and journal/WAL artifacts, and protected file permissions for all companions, including the WAL index. Qualify the engine's `STRICT`, JSON, generated columns and trigger behavior under `trusted_schema=OFF`. Verify `integrity_check`, `foreign_key_check`, and the codec's applicable integrity check. Use an engine-supported consistent encrypted backup and test restore. Treat an offline copy of a DB without its WAL as unsafe. Preserve backed-up data on migration failure or corruption, and approve key recovery and retention under Q03/Q11. A consented volatile session must be separate from any locked durable store. Publish exact license notices for the encryption engine and native dependencies. [SQLCipher API](https://www.zetetic.net/sqlcipher/sqlcipher-api/) · [SQLCipher license](https://www.zetetic.net/sqlcipher/license/)

**Capacity.** SQL budgets cover logical rows and bytes. Measure DB pages, WAL, indexes, memory, exports, and backup space separately. Migration 001 seeds 50 ordinary records per topic, a 512 MiB global ordinary-history budget, a separate 100 MiB global pin budget, and a 4 MiB application payload ceiling. Treat these as starting policies. The architecture proposes testing 10 simultaneous profiles, 1,000 messages/s of 1 KiB for 30 minutes plus a 5,000/s burst for 10 seconds, and p95 topic-selection latency under 200 ms. Measure actual throughput, memory, disk, UI tail latency, and loss accounting before approving capacity. [Architecture capacity model](UniMQ_System_Architecture_v1.0.md#13-resilience-performance-and-capacity)

## 5. Security boundaries

| Boundary | Production control and acceptance evidence |
| --- | --- |
| Desktop WebView → Rust | Restrict Tauri capabilities to named bundled windows and narrow per-command permissions. Validate sender/window role, profile ownership, every field, rate and size. Use scoped file tokens, restrictive CSP and navigation rules, and no generic SQL, filesystem, shell, network, or keychain permission. Inspect capabilities merged across windows in the actual packaged artifact. |
| Broker → client | Enforce TLS 1.2/1.3, server identity verification, and explicit system-only or per-profile custom-only trust. Import X.509 PEM/DER and qualified PKCS#12 or encrypted key forms in native code. Check key pairing, validity and certificate purpose. Reject TLS downgrade and redirects to another endpoint. Verify equivalent security for TLS and WSS, IPv4/IPv6, custom CA, expired or mismatched identities, and mTLS. |
| Local files and secrets | Limit permissions before creating data. Guard directory ownership, reject unsafe target/path changes and symlinks as applicable, and scope files to explicit user grants. Keep password/key material in vault or wrapped blobs and minimize its lifetime in memory. Redact connection URIs, secret fields, and payloads from logs, reports and default profile exports. |
| Browser origin and broker | Serve the web app over HTTPS with a restrictive deploy-time CSP and explicit approved `wss:` origins in `connect-src`. Validate runtime destinations against that approved set. Enforce broker-side Origin policy and authorization. Use no third-party scripts or telemetry, no credentials in URLs, and no sensitive state in browser storage, cache or diagnostic uploads. If arbitrary broker origins are needed, qualify a dedicated deployment policy before widening access. |
| Software distribution | Protect build and signing identities, lock dependencies, produce an SBOM and notices, and scan npm, Cargo, bundled native components and secrets. Verify packaged CSP, permissions, signatures, install/upgrade behavior, and a disabled remote-listener gate before release. |

Tauri capabilities constrain what an exposed WebView can invoke. Core-side validation and packaged verification are required for each command. Shared test fixtures cover cross-profile isolation, stale callbacks, malformed payloads, binary fidelity, and redaction. [Tauri capabilities](https://v2.tauri.app/security/capabilities/) · [Tauri CSP](https://v2.tauri.app/security/csp/) · [Architecture threat model](UniMQ_System_Architecture_v1.0.md#12-security-architecture-and-threat-model)

## 6. Cross-platform release and verification

| Target | Initial qualification matrix | Release verification |
| --- | --- | --- |
| Windows | Windows 11 x64, WebView2, signed NSIS installer | Test on a clean host with WebView2 provisioning. Verify Authenticode, Credential Manager, filesystem access, upgrade, and sleep/reconnect. |
| macOS | Apple Silicon and Intel on approved supported macOS versions, WKWebView, signed app in a notarized DMG | Test both CPU families, Keychain, native file dialogs, clean install, and migration. Run a native package smoke path on macOS because `tauri-driver` does not drive desktop WKWebView. |
| Linux | Ubuntu 24.04 LTS x64 as the first qualified distribution, WebKitGTK, `.deb` | Verify native runtime dependencies, package integrity, and Secret Service on an unlocked and locked session. Qualify additional distributions, ARM64 and AppImage before claiming support. |
| Web | Supported desktop Chrome, Edge, Firefox and Safari on HTTPS | Test approved WSS origins and broker authorization, browser certificate handling, worker limits, keyboard access, downloaded binary fidelity, and reconnect after tab visibility changes. |

Build desktop artifacts on native CI runners with the pinned Rust and Node toolchains. Install the corresponding platform toolchain and WebView SDK prerequisites, including MSVC and Windows SDK on Windows, Xcode tools on macOS, and WebKitGTK 4.1 development packages on the Linux build image. Restore JavaScript dependencies with `npm ci` and lock native builds and tests with Cargo. The desktop pipeline packages the static renderer through the Tauri CLI. The web pipeline publishes its static build with HTTPS, the deployment's CSP, and separate caching rules for versioned assets and HTML. [Tauri build prerequisites](https://v2.tauri.app/start/prerequisites/)

Sign platform releases using protected CI signing identities and publish checksums and provenance. Choose the update channel under Q12. If self-update is selected, require both signed Tauri update artifacts and platform-specific release signing where applicable, test tampered updates and safe migration, and restrict rollback to an application version that can open the store or a verified encrypted backup. Publish only qualified platform versions and architectures. [Tauri distribution](https://v2.tauri.app/distribute/) · [Tauri updater](https://v2.tauri.app/plugin/updater/) · [Tauri WebDriver platforms](https://tauri.app/develop/tests/webdriver/manual-setup/)

| Gate | Evidence required |
| --- | --- |
| Protocol and client flows | Test real MQTT 3.1.1/5.0 brokers with independent publisher/subscriber peers. Exercise all supported transports, QoS handshakes, session recovery, ACL rejection, invalid certificates, generation fencing and truthful failure states. Use disposable certificate chains and broker fixtures. |
| SQLite and integrity | Exercise fresh install, migrations, per-topic 50-of-60 retention, cross-profile isolation, independent pins, bounded search, encrypted artifacts, disk-full and crash recovery, interrupted exports, and restore. Use the exact shipping cipher binary in this matrix. |
| UI and accessibility | Playwright exercises shared web workflows in Chromium, Firefox, and WebKit, with Safari validation on release hardware. Use native tests for platform dialogs, clipboard, installation, updates and vault integration. Verify keyboard navigation, focus, labels, contrast and screen-reader completion of core workflows. |
| Capacity and fault handling | Exercise noisy and disconnected brokers, bounded MQTT/IPC queues, shutdown, stalled exports and writers, temporary disk pressure, oversized inputs, mixed traffic, and measurable gaps. Compare with approved throughput and resource limits. |
| Product acceptance | Map tests to F01–F13, core E2E-01/05/06/07/08/09 and security E2E-S01–S08. Gate E2E-02/03/04 on approval of the later modules. Record actual broker, OS, WebView, browser and dependency versions with results. |

## 7. Delivery order and open decisions

1. Qualify a packaged Tauri static renderer, both MQTT protocol adapters with TLS/WSS, and the encrypted migration plus vault on each OS. Establish desktop and web contract tests. Record the supported MQTT capability matrix before wiring UI promises to adapters.
2. Connect the preview UI for profiles, trust, connections, subscriptions, topics, publishing and binary-safe inspection to the Rust core. Deliver direct WSS browser workflows through the worker and shared UI contracts.
3. Wire persistence, bounded history, pins, search, workspaces, resumable export and diagnostics to the supplied schema. Qualify migration/recovery and release gates. Preserve original data on import, and require explicit user selection and preview for any migration from legacy artifacts.
4. Approve trust and certificate policies (Q01–Q02), recovery and backup policy (Q03/Q11), MQTT session and publish semantics (Q04/Q09), measured capacity and data policies (Q05–Q08/Q10), and platform/update compatibility (Q12). Approve browser broker origins and browser support before publishing the web app. Future modules stay disabled until Q13–Q15 are resolved.

**Current verification.** The local initializer verifies migration 001 using the application’s SQLite driver. The database test suite exercises fresh initialization, existing data preservation, refusal of unrelated files, and the health endpoint’s ready and unavailable responses. This covers local schema and API behavior. SQLCipher encryption, packaged Tauri behavior, browser broker integration, and performance still require qualification.
