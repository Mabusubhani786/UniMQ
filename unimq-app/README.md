# UniMQ local web workbench

The Next.js App Router serves the workbench and mounts the Hono API under `/api`. Pages use the design tokens in [global CSS](app/globals.css). The SQL migration owns the schema and its constraints. [Project requirements](../README.md)

## Run locally

Use Node.js 22.18 or newer in the 22.x series, or Node.js 24 or newer. From this directory, run:

```bash
npm ci
npm run dev
```

The local Next.js server creates or upgrades SQLite at startup before serving pages and API requests. To run a production web build locally, use `npm run build` followed by `npm run start`. The SQLite file lives on the computer running Next.js.

## Desktop installers

Build from this directory on the target OS using Node.js and Rust for the same CPU architecture. For macOS installers, use Node.js 22.18 or newer in the 22.x series so the included runtime supports Monterey. Build on an Intel Mac for the x64 installer and on an Apple Silicon Mac for the arm64 installer.

```sh
npm ci
npm run tauri -- build --ci
```

Tauri puts installers in `src-tauri/target/release/bundle/`. The installer bundles the standalone Next.js server, the build machine's Node.js runtime, and the native SQLite binding. UniMQ starts the server on loopback and creates `unimq.sqlite` in the user's local app data directory. The same directory contains `desktop-server.log` for startup diagnostics. If the Node.js distribution keeps its license outside its usual installation directory, set `UNIMQ_NODE_LICENSE` to that file before building.

| Build machine or VM | Command | Files to share |
| --- | --- | --- |
| macOS (Intel or Apple Silicon) | `npm run tauri -- build --bundles dmg --ci` | `.dmg` |
| Windows | `npm run tauri -- build --bundles "nsis,msi" --ci` | `.exe`, `.msi` |
| Linux | `npm run tauri -- build --bundles appimage,deb --ci` | `.AppImage`, `.deb` |

macOS and Windows signing require the distributor's credentials and are separate from these test builds.

Open **Connections**, create a workspace, then choose **New connection**. Select **MQTT** or **WS** and enter the broker host, port and credentials. Choose **Save & Connect** or save the settings and connect later. [Open Connections](http://127.0.0.1:3000/connections)

Open a saved broker from **Connections** to go straight to Workbench. UniMQ uses the saved password when available. Supply any client certificates and confirm plaintext connections when prompted. Workbench subscribes to `#` automatically and groups arriving topics by slash-separated levels in the broker tree. Use **Search topics** in the Workbench header to filter the tree and select a topic to inspect its latest payload. Workspace subscriptions and latest payload previews live in memory until disconnect.

Incoming messages highlight their topic and ancestor rows. Select a topic to browse or filter up to 50 recent in-memory messages. Payload inspector shows the full received payload, formatted when it is valid JSON, and offers a copy icon next to the exact topic path. **Infer JSON schema** opens a searchable sheet. The selected message sheet has independently scrolling JSON and tree panes, a shared filter, and **Copy payload** and **Export payload** in the footer. Under memory pressure, older messages or topics are evicted without cutting the bytes of retained messages. Use **Start export** and **Stop export** in Payload inspector to save incoming messages from the broker connection as a JSON array. Export records preserve the complete payload bytes as Base64.

The Node server binds to loopback by default. Use one server process per database. UniMQ connects to the host and port saved in each broker profile, and changes take effect on the next connection. Enabling **TLS encryption** encrypts either transport and opens **Advanced certificates** for a private server CA or client credentials. Certificate verification checks the server's identity whenever TLS is on. Plaintext requires explicit confirmation because the broker credentials and messages travel without TLS.

### Web hosting

The current workbench requires a local Node process that owns a persistent SQLite file, the OS credential store, and live MQTT connections. Its API accepts loopback requests. Vercel Functions use instance-local temporary storage and have execution time limits, including for streaming responses. [Vercel file system support](https://vercel.com/docs/functions/runtimes#file-system-support) · [Vercel function duration](https://vercel.com/docs/functions/limitations#max-duration)

On Vercel, Connections initializes a separate SQLite database in the browser and persists it in IndexedDB for that site. It stores workspaces, broker profile settings, and preferences on that browser. The local workbench handles live MQTT connections. Expose Vercel’s `VERCEL` system variable to enable browser mode. [Vercel system environment variables](https://vercel.com/docs/environment-variables/system-environment-variables)

## Local SQLite and API

Copy `.env.example` to `.env` to set the local database path. Use `.env.local` for machine-specific overrides.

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

The Hono CLI can inspect or exercise the local API without starting Next.js. Pass `--external better-sqlite3` so the checker can load the native SQLite binding.
