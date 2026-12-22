# UniMQ technology stack

UniMQ is an Electron desktop app with a Next.js renderer. The Electron main process manages MQTT broker connections through MQTT.js. The renderer communicates with it through the preload bridge and Electron IPC.

Versions below are resolved from [package-lock.json](../package-lock.json). Development commands come from [package.json](../package.json).

| Layer | Current stack | Role in UniMQ |
| --- | --- | --- |
| Desktop runtime | Electron 31.7.7 | Creates the desktop window and runs MQTT operations in the main process. |
| Renderer | Next.js 16.2.6 App Router, React and React DOM 19.2.4, TypeScript 5.9.3 | Implements the desktop screens under `app/` and exports static assets to `out/`. |
| Styling and components | Tailwind CSS and its PostCSS plugin 4.3.3, shadcn CLI 4.19.0, Base UI 1.7.0, Lucide React 1.34.0, next-themes 0.4.6 | Provides local UI components, CSS theme tokens, icons and theme selection. shadcn uses the `base-nova` style. Next.js loads Inter and Geist Mono through `next/font`. |
| Tree components | ReUI and Headless Tree 1.7.0 | Provides the tree primitive and a tree integration example. |
| MQTT client | MQTT.js 5.16.0 | Handles broker connections, subscriptions, publishing and connection events. The main process can configure MQTT 3.1.1 or 5.0 over `mqtt`, `mqtts`, `ws`, or `wss`. The current Connections form creates MQTT 3.1.1 profiles. |
| Renderer state | Zustand 5.0.15 | Holds connection profiles, active connection status, message history and throughput counters in memory. |
| Tooling | Node.js 22+, npm, ESLint 9.39.5, Prettier 3.9.6, concurrently 10.0.5, wait-on 9.1.0 | Installs locked dependencies, checks code and coordinates development. The locked `concurrently` version requires Node.js 22 or later for the desktop development command. |

## Runtime boundaries

- [Electron entry point](../electron/main.js) loads `http://localhost:3000` in development and expects `out/index.html` in production. It enables context isolation and disables renderer Node integration.
- [Preload bridge](../electron/preload.cjs) exposes `window.mqtt` to the renderer. Calls pass through Electron IPC to the [JavaScript MQTT client](../electron/mqtt/mqtt-client.js), and broker events return through the same bridge. The repository also contains a [TypeScript MQTT client](../electron/mqtt/mqtt-client.ts).
- The [Zustand store](../lib/mqtt-store.ts) keeps profiles and the latest 10,000 messages in renderer memory. SQLite history, persistent profiles and live NDJSON export are requirements in the [PRD](UniMQ_Requirements.md).
- MQTT.js connects to an external broker. The [product requirements](../UniMQ_PRD/Phase-1/prd.md) schedule the embedded broker, message queue and job queue for later phases.

## Development and build

Run commands from the UniMQ repository root.

| Command | Purpose |
| --- | --- |
| `npm ci` | Install locked dependencies. |
| `npm run desktop:dev` | Start Next.js, wait for `http://localhost:3000`, then launch Electron with the development renderer. |
| `npm run dev` | Start the Next.js renderer for browser UI development. Desktop MQTT operations use the Electron bridge. |
| `npm run build` | Build the static Next.js export in `out/`. |
| `npm run electron` | Launch Electron, which expects the static renderer at `out/index.html`. |
| `npm run lint` / `npm run typecheck` | Run code and TypeScript checks. |

The [Next.js config](../next.config.ts) selects static export. The existing local `out/` is missing the `index.html` Electron expects, so that artifact cannot launch through the production entry point. The package scripts provide development, build, lint and type checks. Installer packaging and automated E2E tests are outside the current script set.
