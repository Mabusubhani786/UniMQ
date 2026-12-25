# UniMQ local web workbench

The Next.js App Router serves the workbench and mounts the Hono API under `/api`. Pages use the design tokens in [global CSS](app/globals.css). The SQL migration owns the schema and its constraints. [Project requirements](../README.md)

## Run locally

Use Node.js 24 or newer. From this directory, run:

```bash
npm ci
npm run dev
```

The local Next.js server creates or upgrades SQLite at startup before serving pages and API requests. To run a production web build locally, use `npm run build` followed by `npm run start`. The SQLite file lives on the computer running Next.js.

Open **Connections**, create a workspace, then choose **New connection**. Select **MQTT** or **WS** and enter the broker host, port and credentials. Choose **Save & Connect** or save the settings and connect later. [Open Connections](http://127.0.0.1:3000/connections)

Open a saved broker from **Connections** to go straight to Workbench. UniMQ uses the saved password when available. Supply any client certificates and confirm plaintext connections when prompted. Workbench subscribes to `#` automatically and groups arriving topics by slash-separated levels in the broker tree. Use **Search topics** in the Workbench header to filter the tree and select a topic to inspect its latest payload. Workspace subscriptions and latest payload previews live in memory until disconnect.

Incoming messages highlight their topic and ancestor rows. Select a topic to browse or filter up to 50 recent in-memory messages. Payload inspector shows the full received payload, formatted when it is valid JSON, and offers a copy icon next to the exact topic path. **Infer JSON schema** opens a searchable sheet. The selected message sheet has independently scrolling JSON and tree panes, a shared filter, and **Copy payload** and **Export payload** in the footer. Under memory pressure, older messages or topics are evicted without cutting the bytes of retained messages. Use **Start export** and **Stop export** in Payload inspector to save incoming messages from the broker connection as a JSON array. Export records preserve the complete payload bytes as Base64.

The Node server binds to loopback by default. Use one server process per database. UniMQ connects to the host and port saved in each broker profile, and changes take effect on the next connection. Enabling **TLS encryption** encrypts either transport and opens **Advanced certificates** for a private server CA or client credentials. Certificate verification checks the server's identity whenever TLS is on. Plaintext requires explicit confirmation because the broker credentials and messages travel without TLS.

### Web hosting

The current workbench requires a local Node process that owns a persistent SQLite file, the OS credential store, and live MQTT connections. Its API accepts loopback requests. Vercel Functions use instance-local temporary storage and have execution time limits, including for streaming responses. [Vercel file system support](https://vercel.com/docs/functions/runtimes#file-system-support) · [Vercel function duration](https://vercel.com/docs/functions/limitations#max-duration)

Vercel deployments direct visitors to the local workbench setup page and return HTTP 503 for workbench API calls. This uses Vercel’s `VERCEL` system variable, which must be exposed to the deployment. [Vercel system environment variables](https://vercel.com/docs/environment-variables/system-environment-variables)

The planned hosted web version is a separate static HTTPS companion that connects directly to approved WSS broker origins from the browser. Its implementation is pending. [Deployment model](../PRD_UniMQ/TECH_STACK.md#1-deployment-model)

## Local SQLite and API

`UNIMQ_DB_PATH` selects the database and defaults to `.data/unimq.sqlite`. Relative paths resolve from the app directory. `npm run db:init` initializes the web schema or upgrades a v1 database to the 60-table v2 schema. The upgrade removes 11 unused browser ledgers and aborts if any hold records. Workspace connections persist settings and membership in SQLite and keep connection state in memory. Existing databases retain their legacy tables and records. Public CA certificates imported from PEM or DER are stored with a profile. A password entered in the connection form is saved in the system credential store when you choose **Save** or **Save & Connect**. SQLite holds only its reference. Supply client certificate credentials for each connection. [Migration 001](app/database/UniMQ_Schema_v1.0.sql)

| API resource | Operations |
| --- | --- |
| `/api/health` | SQLite readiness and schema version |
| `/api/profiles` and `/api/profiles/:profileId` | List, create, read, update, and archive broker profiles |
| `/api/profiles/import`, `/api/profiles/:profileId/duplicate` | Import and duplicate versioned configuration with fresh client IDs |
| `/api/profiles/save-connect`, `/api/profiles/:profileId/connect`, `/connection` | Save and connect to the committed profile revision, connect an existing profile, or disconnect |
| `/api/profiles/:profileId/subscriptions` | List, add, replace, or remove subscription intents. Save and apply sets with `/subscription-presets`. |
| `/api/profiles/:profileId/live`, `/live/start` | Read the live topic tree and establish the default live subscription |
| `/api/profiles/:profileId/publishes`, `/templates` | Publish with a client-generated request ID and manage publish templates |
| `/api/profiles/:profileId/schemas`, `/live/payloads/:messageId` | Manage saved JSON schemas. Live payload routes expose `/structured`, `/schema`, `/validate`, and `/value` for available payloads. |
| `/api/workspaces`, `/workspaces/:workspaceId/open`, `/settings` | Manage saved workspace membership and selection, theme, and keyboard shortcuts |

Profiles default to clean MQTT sessions and explicit connect. A profile can opt in to persistent sessions and up to five reconnect attempts on transient failures. With persistence enabled, MQTT 5 requests a one-hour session expiry. The runtime restores desired subscriptions and leaves ambiguous sends for review. The local Next.js workbench continues to use development SQLite. [Release acceptance](../PRD_UniMQ/UniMQ_PRD_v1.0.md#7-end-to-end-business-workflows-and-release-acceptance)

## Verification

```bash
npm run db:test
npm run api:test
npm run typecheck
npm run lint
npm run build
```

Run `npm run api:e2e` to exercise a disposable loopback MQTT 3.1.1 broker. Set `UNIMQ_TEST_BROKER_PORT` to test with a separately managed loopback broker. The suite uses a temporary database, two workbench profiles, independent MQTT clients and unique fixture topic paths.

For an external MQTT 5 broker, set `UNIMQ_TEST_BROKER_PROTOCOL=5.0`. Set `UNIMQ_TEST_CA_FILE` for TLS and both `UNIMQ_TEST_CLIENT_CERT_FILE` and `UNIMQ_TEST_CLIENT_KEY_FILE` for a broker requiring mutual TLS. Use a disposable local listener and certificates.

Run `cargo test --locked --manifest-path native-core/Cargo.toml` to exercise native SQLCipher initialization and rejected-key recovery. The automated test injects a fixture key provider and runs independently of the system credential store.

## Build the desktop app

Install Rust, Cargo, and the Tauri system dependencies for your platform. The bundled OpenSSL build also requires Perl. Run these commands from `unimq-app/`. [Tauri v2 prerequisites](https://v2.tauri.app/start/prerequisites/) · [Vendored OpenSSL prerequisites](https://docs.rs/openssl/latest/openssl/#vendored)

After installing Rust with Rustup, open a new terminal so `cargo` is on your PATH.

```bash
npm ci
npm run build:desktop
```

The Tauri v2 CLI builds the static renderer and compiles the native executable with the Cargo lockfile. The current configuration produces the executable under `src-tauri/target/release/`. On first launch, UniMQ initializes an encrypted database from the embedded schema in the current user's app data directory. It stores the key in macOS Keychain, Windows Credential Manager, or a running Secret Service on Linux. The desktop app reports storage readiness. The native MQTT workbench remains pending.

Install GitHub CLI and sign in once with `gh auth login --hostname github.com`. Then build for all supported desktop operating systems with one command:

```bash
npm run build:desktop:all
```

The command starts **UniMQ qualification** on the repository’s default branch. To build another branch already on GitHub, pass `-- --ref <branch>`. Download the macOS (Intel and Apple Silicon), Windows, and Linux executables from the workflow run’s artifacts. [Workflow](../.github/workflows/unimq-qualification.yml) · [GitHub CLI](https://cli.github.com/)

The Hono CLI can inspect or exercise the local API without starting Next.js. Pass `--external better-sqlite3` so the checker can load the native SQLite binding.
