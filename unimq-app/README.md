# UniMQ application

UniMQ runs in a local browser or in Tauri on macOS, Windows, and Linux. The Next.js App Router serves the shared UI and mounts the Hono API under `/api`. MQTT.js manages live broker connections, and SQLite stores profiles, workspaces, and settings. [Project overview and requirements](../README.md)

## Run locally

Use Node.js 22.18 or newer in the 22.x series, or Node.js 24 or newer. Run these commands from `unimq-app/`.

```bash
npm ci
npm run dev
```

Open [Connections](http://127.0.0.1:3000/connections). Next.js initializes or upgrades the local SQLite database at startup. For a production web build, run `npm run build` and then `npm run start`.

To develop in the desktop window, stop the standalone web dev server and run `npm run tauri -- dev`. Tauri starts Next.js on port 3000. If it reports that another Next.js instance is running, stop the existing UniMQ dev process and retry. [Tauri system prerequisites](https://v2.tauri.app/start/prerequisites/)

## Use the workbench

1. Open **Connections**, create or select a workspace, then choose **Add connection**. Enter the broker host, port, and credentials. Choose MQTT 3.1.1 or 5.0 and select **Save & Connect** to open Workbench.
2. Workbench subscribes to `#` and groups topics by path. Use **Search topics** to find a topic, then select it to see the latest payload and up to 50 recent messages. The History badge shows how many messages are in the buffer. When the buffer is full, each new message replaces the oldest. **Auto Expand** defaults to **Off** and can be changed under **Settings → Appearance**.
3. Use **Publish** to send to the selected broker and topic. The payload tools let you copy or export a message and infer a JSON schema. **Start export** and **Stop export** save incoming messages as a JSON array with Base64-encoded payload bytes. The live topic tree and history are held in memory for the connection.

The Connections screen uses a responsive card grid with broker status, Host and Protocol, TLS controls, and a full-width Connect or Disconnect action. Browser and desktop styles live in [the app stylesheet](app/globals.css). Standard action buttons are 28px tall with a mouse or trackpad and 44px with a touch-first pointer. Controls embedded in input fields stay compact.

### Broker transports and passwords

| Transport selector | TLS off | TLS on |
| --- | --- | --- |
| MQTT | `mqtt://` · port `1883` | `mqtts://` · port `8883` |
| WS | `ws://` · port `80` | `wss://` · port `443` |

Ports are defaults and can be changed to match the broker. The default WebSocket path is `/mqtt`. TLS always verifies the server certificate. Use the CA field to trust a private CA and **Client certificates** when the broker requires mutual TLS. Plaintext connections require confirmation. Client certificates and their passphrases are supplied for the session.

**Save connection** and **Save & Connect** store a supplied broker password in the system credential store. Reconnecting to the same saved endpoint and username uses that password automatically. In the edit form, leave **Saved password** blank to keep the stored credential. If authentication is rejected, check the saved username and password and confirm that the account can connect to the selected broker.

## Desktop installers

### Download test builds from GitHub Actions

Open **Actions → Desktop installers** on GitHub and select **Run workflow** to build for the configured platforms. When a build finishes, open the run’s **Summary** page and download your ZIP from **Artifacts**. Extract it and use the installer inside. [UniMQ desktop workflow runs](https://github.com/Mabusubhani786/UniMQ/actions/workflows/desktop-build.yml) · [GitHub artifact download instructions](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/download-workflow-artifacts)

| Artifact | Platform | Installer |
| --- | --- | --- |
| `unimq-macos-arm64` | Apple Silicon, macOS 12 or later | `.dmg` |
| `unimq-macos-x64` | Intel, macOS 12 or later | `.dmg` |
| `unimq-windows-x64` | Windows x64 | `.exe` or `.msi` |
| `unimq-linux-x64` | Linux x64 | `.deb` and `.AppImage` when the AppImage bundling step succeeds |

The workflow produces test builds. A downloaded unsigned macOS build can trigger Gatekeeper’s developer verification warning. Distribution outside the Mac App Store requires Developer ID signing and notarization to avoid that warning. [Tauri macOS signing guide](https://v2.tauri.app/distribute/sign/macos/)

### Build on your machine

From `unimq-app/`, run `npm ci`, then use the command for the build machine’s OS. Use Rust 1.92 or newer and install the target platform’s Tauri prerequisites. Node.js and Rust must use the same CPU architecture. macOS installers require Node.js **22.18 or newer in the 22.x series**. Use the Intel toolchain for the x64 DMG and the native Apple Silicon toolchain for the arm64 DMG. Use a Linux or Windows machine or VM to build for that OS. [Tauri system prerequisites](https://v2.tauri.app/start/prerequisites/)

| Build machine or VM | Command | Files to share |
| --- | --- | --- |
| macOS (Intel or Apple Silicon) | `npm run tauri -- build --bundles dmg --ci` | `.dmg` |
| Windows | `npm run tauri -- build --bundles "nsis,msi" --ci` | `.exe`, `.msi` |
| Linux, first build | `npm run tauri -- build --bundles deb --ci` | `.deb` |
| Linux, after a successful build | `npm run tauri -- bundle --bundles appimage --ci --verbose` | `.AppImage` |

Installers appear under `src-tauri/target/release/bundle/`. The desktop bundle includes the standalone Next.js server, a Node.js runtime, and native SQLite and credential-store modules. If the build cannot locate the Node.js license, set `UNIMQ_NODE_LICENSE` to the license file supplied with Node.js. Installed builds store `unimq.sqlite` and `desktop-server.log` in the app’s local data directory under `io.unimq.desktop`.

## Web hosting

The current workbench requires a local Node process that owns a persistent SQLite file, the OS credential store, and live MQTT connections. Its API accepts loopback requests. Vercel Functions use instance-local temporary storage and have execution time limits, including for streaming responses. [Vercel file system support](https://vercel.com/docs/functions/runtimes#file-system-support) · [Vercel function duration](https://vercel.com/docs/functions/limitations#max-duration)

On Vercel, Connections initializes a separate SQLite database in the browser and persists it in IndexedDB for that site. It stores workspaces, broker profile settings, and preferences on that browser. The local workbench handles live MQTT connections. Expose Vercel’s `VERCEL` system variable to enable browser mode. [Vercel system environment variables](https://vercel.com/docs/environment-variables/system-environment-variables)

## Local SQLite and API

Copy `.env.example` to `.env` to configure the local development database, or use `.env.local` for machine-specific overrides. `UNIMQ_DB_PATH` defaults to `.data/unimq.sqlite`, relative to `unimq-app/`. Use one server process per database. `npm run db:init` can initialize or upgrade a database before starting the app. The v1-to-v2 migration removes unused browser ledger tables and stops if any of those tables contain records. [SQLite schema](app/database/UniMQ_Schema_v1.0.sql)

SQLite stores profile settings, workspace membership, preferences, imported public CA certificates, and password references. The operating system credential store holds the passwords. Live connections start when requested and keep their state in memory.

| API resource | Operations |
| --- | --- |
| `/api/health` | SQLite readiness and schema version |
| `/api/profiles` and `/api/profiles/:profileId` | List, create, read, update, and archive broker profiles |
| `/api/profiles/import`, `/api/profiles/:profileId/duplicate` | Import and duplicate versioned configuration with fresh client IDs |
| `/api/profiles/save-connect`, `/api/profiles/:profileId/connect`, `/api/profiles/:profileId/connection` | Save and connect to the committed profile revision, connect an existing profile, or disconnect |
| `/api/profiles/:profileId/subscriptions`, `/api/profiles/:profileId/subscription-presets` | Manage subscription intents and save or apply subscription sets |
| `/api/profiles/:profileId/live`, `/api/profiles/:profileId/live/start` | Read the live topic tree and establish the default live subscription |
| `/api/profiles/:profileId/publishes`, `/api/profiles/:profileId/templates` | Publish with a client-generated request ID and manage publish templates |
| `/api/profiles/:profileId/schemas`, `/api/profiles/:profileId/live/payloads/:messageId/structured` | Manage saved JSON schemas and inspect available payloads. Payload routes also expose `/schema`, `/validate`, and `/value` on the same message path. |
| `/api/workspaces`, `/api/workspaces/:workspaceId/open`, `/api/settings`, `/api/settings/shortcuts` | Manage workspace membership and selection, appearance, and keyboard shortcuts |

Profiles default to clean MQTT sessions and explicit connect. A profile can opt in to persistent sessions and up to five reconnect attempts on transient failures. With persistence enabled, MQTT 5 requests a one-hour session expiry. The runtime restores desired subscriptions and leaves ambiguous sends for review. [Release acceptance](../PRD_UniMQ/UniMQ_PRD_v1.0.md#7-end-to-end-business-workflows-and-release-acceptance)

## Verification

```bash
npm run db:test
npm run api:test
npm run api:e2e
npm run typecheck
npm run lint
npm run build
```

Run `npm run api:e2e` to exercise a disposable loopback MQTT 3.1.1 broker. Set `UNIMQ_TEST_BROKER_PORT` to test with a separately managed loopback broker. The suite uses a temporary database, two workbench profiles, independent MQTT clients and unique fixture topic paths.

For an external MQTT 5 broker, set `UNIMQ_TEST_BROKER_PROTOCOL=5.0`. Set `UNIMQ_TEST_CA_FILE` for TLS and both `UNIMQ_TEST_CLIENT_CERT_FILE` and `UNIMQ_TEST_CLIENT_KEY_FILE` for a broker requiring mutual TLS. Use a disposable local listener and certificates.

The Hono CLI can inspect or exercise the local API without starting Next.js. Pass `--external better-sqlite3` so the checker can load the native SQLite binding.
