UniMQ – Technology Stack PRD (Version 1.4 – Final Complete)
Version: 1.4
Date: 2026-08-26
Status: Final

1. Product Overview
   This document defines the technology stack for UniMQ, a lightweight desktop application that combines a full‑featured MQTT client, embedded MQTT broker, message queue system, and job queue system with a unified visual management interface. The technology stack is selected to meet all functional and non‑functional requirements (performance, resource usage, cross‑platform support, security, and maintainability) while keeping the application lightweight and offline‑first. This revision incorporates the use of reactbits.dev for animated UI components and orbs.jakubantalik.com for dynamic background effects, with a strong emphasis on maintaining high performance, no lags, and a small footprint.
2. Business Problem
   UniMQ must provide high‑throughput messaging (10,000 MQTT messages/sec), low memory footprint (<100 MB idle), small installer size (<15 MB), and seamless cross‑platform support. The technology choices must enable rapid development of a complex GUI while ensuring local data persistence, secure storage, and future extensibility. The wrong stack could lead to performance bottlenecks, security vulnerabilities, or excessive binary size. Adding visual effects libraries (reactbits, orbs) must not compromise these goals; therefore, performance optimization and code‑splitting are mandatory.
3. Product Vision
   To build UniMQ on a modern, lightweight, and secure technology foundation that balances developer productivity with runtime efficiency, enabling the application to deliver enterprise‑grade messaging capabilities in a small desktop package, with a visually polished but performant user interface.
4. Goals & Objectives
   Technology Goals:

Achieve target performance metrics (10k msg/s broker, 5k msg/s client, <100 ms UI latency).

Keep installer size <15 MB and memory <100 MB idle.

Ensure cross‑platform consistency (Windows, macOS, Linux).

Provide secure local storage with encryption for sensitive data.

Maintain a modular architecture for future plugin support.

Maintain a modular architecture that allows visual enhancements (reactbits, orbs) without compromising performance.

Objectives:

Use a Rust‑based desktop shell (Tauri) for minimal binary size and native performance.

Use React/Next.js with TypeScript for a responsive, maintainable UI.

Use shadcn/ui as the base component system, supplemented by reactbits.dev for advanced animated components (used sparingly) and orbs.jakubantalik.com for subtle background effects (optional, off by default or low intensity).

Use SQLite for transactional local storage with proper indexing.

Encrypt sensitive data using AES‑256‑GCM with OS‑native key management.

Defer non‑essential features (plugin API, notifications, i18n) to later releases.

Performance Optimization: Implement code splitting, lazy loading, and selective rendering to ensure no UI lag, even with visual effects enabled.

5. Target Users & Stakeholders
   Primary Users:

IoT developers, backend engineers, sysadmins, hobbyists (end‑users of the application).

Stakeholders:

Product Owner / Client Representative.

Development Team (frontend, backend, QA).

Future maintainers/contributors (if open‑sourced later).

6. User Needs & Pain Points
   User Need Pain Point Addressed by Tech Stack
   Lightweight application Tauri + code splitting + lazy loading keeps bundle size and memory low.
   High performance Rust core handles MQTT/broker/queue efficiently; React with virtualization and optimized re‑renders. Visual effects libraries used only when needed, with performance budgets.
   Secure storage of credentials AES‑256‑GCM encryption with OS keychain.
   Cross‑platform consistency Tauri + web UI provides identical experience.
   Responsive UI under load React with virtual scrolling, memoization, and selective background effects.
   Visually appealing but not at cost of speed reactbits and orbs provide aesthetics, but are optional and can be disabled for performance.
   Offline‑first All data in SQLite; no server dependency.
   Smooth user experience even with animations Reduce Motion setting, lazy loading, and performance budgets.
   Ability to disable animations on low‑end devices User‑accessible Reduce Motion setting; automatic conservative heuristic.
7. Product Scope
   In Scope (Technology):

Desktop shell: Tauri (Rust backend + system webview).

Frontend: Next.js (React) with TypeScript.

UI components: shadcn/ui + reactbits.dev (for selected animated components like buttons, modals, loaders, etc.).

Background effects: orbs.jakubantalik.com (optional, used only in non‑critical areas like dashboard background, with lazy loading).

Database: SQLite (local file) with WAL mode and indexes.

API communication: Tauri Commands (IPC) between frontend and Rust backend.

Encryption: AES‑256‑GCM for sensitive fields; keys in OS secure storage.

Build tooling: Vite (via Next.js or Tauri’s bundler), Cargo for Rust.

Out of Scope:

Backend server or cloud components.

Plugin API (deferred).

Desktop notifications (deferred).

Localization infrastructure (English only).

High‑performance backend storage mode (deferred; optimize SQLite first).

Performance Mode (separate from Reduce Motion) – deferred beyond MVP.

8. Product Modules (Technology Components)
   Desktop Shell Module – Tauri runtime, window management, file dialogs.

UI Module – Next.js/React frontend, Tailwind CSS, shadcn/ui, reactbits.dev components, orbs background (lazy‑loaded).

Native Core Module – Rust backend: MQTT client, embedded broker, message queue, job queue, rule engine.

Persistence Module – SQLite database with migrations, indexing, WAL.

Security Module – AES‑256‑GCM encryption, OS keychain integration.

IPC Module – Tauri Commands for all frontend‑backend communication.

Build & Packaging Module – Tauri bundler for installers (NSIS/MSI, DMG, AppImage/deb).

9. Features (Technology Stack)
   Tauri Shell: Native window, minimal overhead.

Next.js/React UI: Component‑based, SPA mode.

TypeScript: Type safety.

shadcn/ui: Base accessible components.

reactbits.dev: Additional animated components for specific interactions (e.g., animated buttons, progress indicators, modals). Used only where they enhance UX without causing noticeable performance impact. MVP: only Orb and CountUp. Post‑MVP: others with license verification.

orbs.jakubantalik.com: Subtle animated background (e.g., on dashboard or empty states). Implemented with low frame rate and limited particle count; can be disabled in settings.

Tailwind CSS: Styling.

SQLite: Local storage.

Tauri Commands: IPC.

Encryption: AES‑256‑GCM.

Rust Crates: rumqttc for MQTT client, rumqttd for embedded broker, serde, rusqlite, tokio, keyring.

State Management: Zustand for UI/session state; Rust/Tauri and SQLite for durable state.

Testing: Vitest + Playwright + Rust cargo test.

CI/CD: GitHub Actions with code signing for release builds.

10. Feature Requirements (Detailed Tech Decisions)
    10.1 Desktop Framework – Tauri
    Use Tauri 2.x (or latest stable).

Rust backend.

System webview (WebView2 on Windows, WKWebView on macOS, WebKitGTK on Linux).

Bundler must produce installers <15 MB.

Enable filesystem and shell plugins with scope restrictions.

10.2 UI Framework – Next.js
Use Next.js in static export mode (or pure React with Vite if simpler; decision: Next.js for routing and structure).

All pages client‑side rendered.

React 18+ with concurrent features.

10.3 Programming Language – TypeScript
Use TypeScript 5.x.

Shared types for IPC.

10.4 UI Component System – shadcn/ui + reactbits.dev
Primary System: shadcn/ui remains the base for all functional UI components (buttons, dialogs, tables, forms, etc.).
reactbits.dev is used strictly as a supplement for decorative/interaction enhancements only, never replacing shadcn/ui.

Allowed React Bits Components (MVP & Post‑MVP):

Component Usage MVP
Orb Dashboard ambient background Yes
Count Up Dashboard KPI number transitions Yes
Animated Gradient Optional premium dashboard treatment Post‑MVP (license verification required)
Text Animations Hero/empty‑state micro‑interactions Post‑MVP (license verification required)
Spotlight / Hover Effects Selected cards or premium interaction states Post‑MVP (license verification required)
Magnetic / Cursor Effects Marketing‑style interactions No
Particle Effects Decorative backgrounds No
Complex 3D/WebGL Visual decoration No
Rule: React Bits must not replace shadcn/ui. Use it only where the animation materially improves UX. All React Bits components must be wrapped behind local components in a dedicated effects/ directory (see Section 20 for architecture).

10.5 Background Effects – orbs.jakubantalik.com
Integration is now defined as:

Lazy Loading: The Orb component is dynamically imported only after the dashboard has mounted, using client‑side dynamic import with SSR disabled.

Application Startup → Core dashboard renders → then dynamic import of Orb → initialize animation.

Load only on pages that use it.

Never block application startup, SQLite initialization, or dashboard KPI rendering.

Respect prefers-reduced-motion.

Disable on low‑performance devices if necessary – based on a lightweight runtime heuristic (conservative; uses navigator.hardwareConcurrency as one signal but not the sole determinant).

Use GPU‑friendly transforms; avoid excessive canvas/WebGL rendering.

Performance requirement: Decorative animation must be non‑critical UI and never part of the critical rendering path.

10.6 Styling – Tailwind CSS
Tailwind CSS 3.x (or 4.x if stable).

Dark mode via class strategy.

CSS variables for theming.

10.7 Local Database – SQLite
SQLite 3.x via rusqlite.

DB file in a fixed application-data directory (not user-selectable).

WAL mode, foreign keys, busy_timeout.

10.8 Database Strategy
Schema with indexes.

In‑memory for hot message history, periodic flush to SQLite if persistence enabled.

Transactions for bulk operations.

10.9 Backend Server
None.

10.10 Native Backend Layer – Rust via Tauri
Rust core handles MQTT, broker, queues, jobs, rules.

MQTT client: rumqttc (supports MQTT5).

Embedded broker: Use rumqttd for MVP with an internal broker abstraction. If rumqttd lacks required features (e.g., bridging), implement missing capabilities internally first; consider upstream contribution later.

Message queue/job queue: custom with VecDeque and SQLite for durable.

Async runtime: Tokio (for concurrency, timers, I/O).

10.11 Data Storage
Local only.

10.12 API Layer – Tauri Commands
Define commands for all operations.

Use Tauri events for real‑time updates.

10.13 Encryption – AES‑256‑GCM
As before.

10.14 Key Management
OS keychain via keyring crate.

10.15 Plugin API – Deferred
Modular architecture.

10.16 Desktop Notifications – Deferred.
10.17 Localization – English only; centralized strings.
10.18 License – Proprietary
Code is proprietary; no open‑source license.

Third‑party libraries retain their respective licenses (MIT, Apache, etc.). Ensure compliance.

License verification is a release gate for any third‑party visual components (see Section 24).

10.19 State Management – Zustand
Use Zustand for UI/session state (e.g., active tab, selected topic, UI preferences).

Durable state belongs in SQLite; runtime state in Rust/Tauri; Zustand mirrors for rendering.

Use selectors to avoid re‑renders.

11. Functional Requirements (Technology)
    FR-T1: Native app on Windows 10+, macOS 11+, Linux.

FR-T2: UI in system webview.

FR-T3: Business logic in Rust.

FR-T4: Communication via Tauri commands/events.

FR-T5: Persistent data in SQLite.

FR-T6: Sensitive data encrypted with AES‑256‑GCM.

FR-T7: Encryption keys in OS secure storage.

FR-T8: Works offline.

FR-T9: Installer <15 MB.

FR-T10: Dark/light themes.

FR-T11: The app must remain responsive (no UI lag) even when visual effects (reactbits/orbs) are active, through code splitting and lazy loading.

FR-T12: The application must include a user‑accessible "Reduce Motion" setting that disables or reduces decorative animations when enabled.

FR-T13: The embedded MQTT broker must support MQTT 3.1.1 and 5.0, QoS 0/1/2, retained messages, persistent sessions, LWT, multiple listeners, authentication/ACL, $SYS, and bridging (implemented internally if rumqttd lacks it).

FR-T14: The application must automatically disable or reduce decorative effects on low‑performance devices using a conservative heuristic (e.g., navigator.hardwareConcurrency combined with other signals), in addition to the Reduce Motion setting.

12. Non‑Functional Requirements (Technology)
    12.1 Performance
    Tauri shell must not add significant overhead; UI <100 ms message display latency.

Rust backend: 10k msg/s broker.

SQLite: 2k ops/s.

Search <500 ms for 10k messages.

Additional Performance Budget for Visual Effects:

When React Bits/Orbs are active, the UI must maintain 60 FPS on the baseline reference machine (4+ CPU cores, 16 GB RAM, SSD).

If frame rate drops below 45 FPS or CPU usage exceeds 50% for more than a few seconds, the application should automatically disable or reduce decorative effects (or the user can manually enable "Reduce Motion").

Decorative animations must not add more than 5 MB of memory overhead and 2% CPU usage on average.

12.2 Resource Usage
Binary <15 MB.

Memory <100 MB idle; <200 MB under load.

CPU <1% idle.

Memory and CPU limits apply with effects enabled as well.

12.3 Cross‑Platform
Same codebase.

12.4 Security
TLS 1.2+.

No external calls.

SQLite file permissions.

Third‑party visual libraries must not make external network calls – audited before inclusion.

12.5 Usability
UI responsive.

Keyboard shortcuts.

Visual effects must not distract from core functionality; they should be subtle and optional.

The app must provide a "Reduce Motion" setting under Settings → Accessibility, with options System Default, On, Off.

Automatic conservative low‑performance device detection should reduce effects without user intervention.

12.6 Reliability
Rust memory safety.

SQLite transactions.

Graceful error handling.

12.7 Maintainability
Modular Rust/React.

TypeScript interfaces.

Visual effect libraries kept isolated in specific components to allow easy removal or replacement.

Internal broker abstraction to allow replacement of rumqttd without affecting other modules.

13. User Stories (Technology)
    As a developer, I want to use reactbits.dev components for polished animations without impacting load time, so users get a modern feel without lag.

As a user, I want the background animation (orbs) to be subtle and not slow down the application, so I can focus on debugging MQTT messages.

As a developer, I want to lazy-load heavy visual components, so the initial bundle stays small and the app starts quickly.

As a user, I want to be able to turn off animations if my machine is low-end, so the app remains responsive.

As a user with a low‑end machine, I want to turn off animations via a Reduce Motion setting so the app stays fast.

As a developer, I want third‑party visual components to be wrapped in local components so I can swap them without touching business logic.

As a developer, I want to use Zustand for UI state because it is lightweight and reduces boilerplate, while keeping domain state in Rust/SQLite.

As a user, I want the app to automatically reduce animations if my device is low‑performance, so I don't have to manually adjust settings.

14. Acceptance Criteria (Technology)
    Installer <15 MB on all platforms.

Memory <100 MB idle.

Broker throughput ≥10,000 msg/s.

UI latency <100 ms.

No plaintext sensitive data.

Code compiles.

Using reactbits/orbs on dashboard, the UI maintains 60 FPS on reference hardware (4-core CPU, 8 GB RAM) and memory stays under 200 MB.

With "Reduce Motion" or performance mode enabled, animations are disabled and no visual effects cause lag.

The "Reduce Motion" setting exists and when set to On, all decorative animations (Orb, CountUp, hover effects, animated gradients) are disabled or reduced to static states.

The system prefers-reduced-motion preference is respected automatically.

License verification for React Bits and Orbs is completed and recorded; each component has a license permitting commercial/proprietary use.

Performance tests (Section 28) pass on baseline and lower‑end machines.

The embedded broker (rumqttd) successfully passes all functional broker tests (MQTT 3.1.1/5.0, QoS, retained, LWT, auth, ACL, $SYS, bridging).

The automatic low‑performance detection reduces or disables effects on the lower‑end test machine without user intervention.

15. User Flows & Workflows (Technology)
    Development Workflow:

Developer writes React component using shadcn/ui and Tailwind.

Developer defines Tauri command in Rust and corresponding TypeScript type.

Frontend calls invoke('command_name', args); backend processes and returns data.

Real‑time events emitted from Rust to frontend via Tauri emit.

Build Workflow:

Frontend builds to static assets (next build or vite build).

Tauri bundles Rust binary and static assets into platform installer.

CI pipeline builds for all three platforms.

Runtime Data Flow:

User action in UI → Tauri command → Rust backend → SQLite or network → response/event → UI update.

Visual Effects Loading:

Application startup renders core dashboard with shadcn/ui.

After dashboard mounts, Orb is dynamically imported and initialized (if not reduced motion or low‑performance).

CountUp components are lazy loaded only when KPI cards are visible.

Low‑Performance Detection Flow:

On startup, application checks navigator.hardwareConcurrency and potentially other signals (e.g., device memory API if available).

If heuristic indicates low performance, decorative effects are disabled or reduced automatically, and user is notified via a subtle indicator.

16. Business Rules (Technology)
    All sensitive data must be encrypted before writing to SQLite.

Encryption key must be retrieved from OS secure storage at runtime; no fallback to hardcoded key.

Database migrations must be versioned and applied automatically on startup.

No direct access to SQLite from frontend; all DB operations go through Rust.

Only Tauri commands may access the file system for export/import.

Third‑party licenses must be reviewed and included in the distribution.

Visual effects libraries must not be part of the critical rendering path; they must be asynchronously loaded.

A "Reduce Motion" setting must exist that disables non‑essential animations.

Third‑party licenses must be reviewed and recorded before release; any component lacking a suitable license must be replaced.

The embedded MQTT broker must be accessed through an internal abstraction.

The automatic low‑performance detection must be conservative and only disable effects when there is strong evidence of low capability; false positives should be minimized.

17. Roles & Permissions (Technology)
    Frontend (React): No direct filesystem/database/network access except via Tauri commands.

Backend (Rust): Full access to OS resources, but only exposed via defined commands.

User: Runs application with normal user privileges; no admin required except for privileged ports (<1024) which can be avoided.

OS Secure Storage: Only the application (identified by bundle ID) can access its stored keys.

18. Data Requirements (Technology)
    SQLite schema versioned using PRAGMA user_version.

Tables as per UniMQ data model: Connection, StoredMessage, MessageQueue, Exchange, Binding, Job, RoutingRule, Settings.

Indexes: idx_connection_name (unique), idx_storedmessage_topic_timestamp, idx_job_status, etc.

For message history, if persistence enabled, use a capped table or delete older entries on insert to maintain N limit.

Use BLOB for payloads, TEXT for JSON.

19. Integration Requirements (Technology)
    Tauri ↔ React: Tauri Commands and Events.

Rust ↔ SQLite: rusqlite crate with connection pooling (or single connection with WAL).

Rust ↔ MQTT: rumqttc (client) and rumqttd (broker); both support MQTT 3.1.1 and 5.0.

Rust ↔ OS Keychain: keyring crate.

Rust ↔ File System: Tauri filesystem plugin or std::fs in Rust.

Rust ↔ External Processes: std::process::Command for script execution.

React ↔ reactbits/orbs: Component imports, but with lazy loading and code splitting; wrapped in local components.

Async Runtime: Tokio for all asynchronous operations in Rust.

Testing: Vitest for TypeScript unit tests, Playwright for E2E UI, cargo test for Rust.

20. UI/UX Requirements (Technology)
    Component Architecture:

text
components/
├── ui/ # shadcn/ui (all functional components)
├── analytics/ # Product-specific components
└── effects/ # React Bits / decorative effects
├── Orb.tsx
├── CountUp.tsx
└── ...
All React Bits components must be wrapped inside local components in effects/.

Business logic must never directly import React Bits; only the wrapper components may.

Keep React Bits out of business logic and state management; they are presentational only.

Animation configuration stays within these wrapper components.

State Management (Zustand):

Use Zustand for UI/session state (e.g., active tab, selected topic, UI preferences).

Durable state (connections, rules, queues, jobs) is persisted in SQLite via Rust backend; frontend fetches via Tauri commands and stores in Zustand for rendering.

Runtime state (live messages, broker stats, job progress) is streamed via Tauri events and stored in Zustand.

Keep state selectors optimized to avoid unnecessary re‑renders.

Reduce Motion Setting:

Under Settings → Accessibility, provide a "Reduce Motion" option with three choices: System Default, On, Off.

When On (or if system prefers reduced motion and setting is System Default), the following are disabled or significantly reduced:

Orb animations

Count‑up animations

Page transitions

Hover animations

Animated gradients

Decorative particle effects

Chart entrance animations

Other non‑essential motion

The application must never rely on animation to communicate essential information.

Automatic Low‑Performance Detection:

Implement a lightweight heuristic that runs at startup (and possibly on window resize).

Signals: navigator.hardwareConcurrency (if available), device memory (if available), initial frame rate measurement (short test), or other non‑intrusive checks.

Be conservative: only disable effects if the device clearly falls below a threshold (e.g., <=2 cores or <=4 GB RAM) or if initial frame rate is consistently <30 FPS.

When effects are auto‑disabled, show a small unobtrusive notice in the UI with an option to re‑enable.

Performance Optimizations:

Use React.memo, useCallback, and code splitting for non‑critical components.

Avoid heavy animations during high message throughput.

Virtualize message lists with @tanstack/react-virtual.

Use GPU‑friendly transforms in CSS animations.

21. Security & Privacy Requirements (Technology)
    TLS 1.2+ enforced by MQTT crates.

AES‑256‑GCM encryption for passwords, private keys.

SQLite file permissions set to 600 (owner read/write only) where possible.

No telemetry or analytics; no external calls except user-initiated.

All external command execution restricted to user-selected scripts; path validated.

Tauri CSP configured to disallow remote content.

Ensure that the reactbits and orbs libraries do not make external network requests; audit their source code before inclusion.

22. Notifications & Error Handling (Technology)
    Errors from Rust commands returned as structured Result<T, E>; frontend displays toast or dialog.

Real‑time errors (e.g., MQTT disconnect) emitted via Tauri events and shown in status bar.

Logging: use log crate in Rust with output to file (optional) and console; frontend uses console.error.

No desktop notifications (deferred).

23. Reports & Analytics (Technology)
    Dashboard metrics computed from backend state and exposed via Tauri events at 1 Hz.

No external analytics; all reporting local.

SQLite can be queried for basic stats (e.g., message count per topic) via Rust commands for UI.

24. Dependencies & Constraints (Technology)
    Tauri: requires Rust toolchain, Node.js for frontend, platform-specific build tools (WebView2 on Windows, etc.).

SQLite: native library bundled with Tauri (or use sqlite3 bundled).

Rust crates: must have compatible licenses (MIT/Apache preferred).

Node packages: must be audited for vulnerabilities; lock file committed.

Binary size constraint: avoid large dependencies; strip symbols in release builds.

New Dependency Constraints:

License Verification (Release Gate):

Every React Bits component used must have a license that explicitly permits commercial/proprietary use, or it must be replaced with an internally implemented equivalent.

The Orbs component from jakubantalik.com must have its source repository/component license verified before approval. Do not rely solely on the component name or repository reputation.

Record each component and its license in the project's third‑party dependency/license inventory.

Bundle Size: These libraries must be code‑split and lazy‑loaded; they must not increase the initial bundle beyond acceptable limits (initial JS bundle < 2 MB gzipped).

CI/CD: Use GitHub Actions. Build/test/package macOS and Windows targets using GitHub Actions secrets for signing credentials.

Code Signing: Required for release builds:

macOS: Apple Developer ID signing + notarization.

Windows: Authenticode/code-signing certificates.

Signing should occur only in protected CI release workflows.

Database location: Fixed application-data directory for MVP; user cannot select custom location.

Encryption key backup: Out of scope for MVP. Cross‑device key export/import is a future feature.

React Bits post‑MVP components: Each component requires individual license verification before use.

25. Assumptions
    The development team is proficient in TypeScript and Rust.

The target platforms are standard desktop environments with webview support (WebView2 installed on Windows 10 via update; WKWebView on macOS; WebKitGTK on Linux).

Tauri’s capabilities are sufficient for all required native operations (file system, shell, events).

SQLite performance is adequate for MVP; no need for high‑performance backend storage.

The application will not need to run on older Windows (7/8) or macOS (<11).

It is assumed that reactbits and orbs can be integrated with shadcn/ui without conflicts and that their licenses will pass review. If not, fallback is to implement similar effects internally.

The use of rumqttd as embedded broker is sufficient for the required features; if gaps are found, we will extend or replace via the internal abstraction.

26. Risks (Technology)
    Tauri maturity: Tauri is younger than Electron; possible limitations or bugs. Mitigation: use stable version, test early.

Linux webview inconsistencies: WebKitGTK may render differently; need testing on common distros.

MQTT broker implementation complexity: Using rumqttd reduces risk, but custom features (e.g., bridging) may require modifications. Mitigation: implement internally via abstraction.

SQLite performance with high message rates: Write throughput may bottleneck. Mitigation: use in‑memory for hot path and batch writes.

Cross‑platform build pipeline: Setting up CI for three OSes can be time‑consuming. Mitigation: use GitHub Actions with platform runners.

Security of key storage: OS keychain APIs differ; keyring crate abstracts, but edge cases may arise.

Updated Risks:

License incompatibility: If React Bits or Orbs have a license that prohibits commercial use, we must replace them. Mitigation: verify early, have fallback plan.

Performance overhead of visual effects: Mitigation: lazy loading, reduce motion, frame rate capping, GPU transforms, and automatic disabling.

Bundle size increase: Mitigation: code splitting and selective usage.

Maintenance burden: Keep effects isolated in effects/ directory.

Low‑performance detection false positives: Could disable effects on capable machines. Mitigation: conservative heuristic and user override.

27. MVP Scope & Priorities (Technology)
    MVP Must Have:

Tauri + React/Next.js + TypeScript + shadcn/ui + Tailwind + SQLite.

Rust MQTT client (rumqttc) and embedded broker (rumqttd with abstraction).

Message queue and job queue implemented in Rust with SQLite durability.

AES encryption with OS keychain.

React Bits usage: only Orb (dashboard background) and CountUp (KPI numbers).

Orbs integration on Dashboard, lazy‑loaded, with reduce motion support.

Code splitting for these libraries.

Reduce Motion setting in Settings.

Zustand for UI state.

Tokio for async runtime.

Fixed SQLite database location in app data directory.

GitHub Actions CI/CD pipeline for build and test.

Conservative automatic low‑performance detection (reduce effects).

MVP Should Have:

Virtualized lists.

Performance monitoring (maybe console logs).

Post‑MVP:

Additional React Bits components (Animated Gradient, Text Animations, Spotlight/Hover) – each requires license verification.

Plugin API, notifications, i18n.

Encryption key backup/export.

User-selectable database location.

High‑performance backend storage.

Performance Mode (separate from Reduce Motion).

28. Success Metrics / KPIs (Technology)
    Installer size <15 MB on all platforms (measured).

Memory usage <100 MB idle (measured).

Broker throughput ≥10,000 msg/s (benchmark).

UI latency <100 ms (performance test).

No plaintext sensitive data in database (security audit).

Build succeeds on CI (GitHub Actions) for all platforms with no manual steps.

Code coverage >70% for Rust backend (optional).

Frontend bundle size <2 MB gzipped (ensure fast load).

Performance Testing Environment:

Test against the actual Tauri desktop application, not only a browser development environment. Baseline and lower‑end machines:

Baseline machine: 4+ CPU cores, 16 GB RAM, SSD/NVMe, modern x64/ARM64.

Lower‑end machine: 4 CPU cores, 8 GB RAM, SSD.

Key Benchmarks:

Benchmark Target
Application cold start ≤ 2 seconds
Dashboard usable ≤ 2.5 seconds
SQLite initialization ≤ 500 ms
100K-event import Establish baseline
1M-event import Establish baseline
Dashboard aggregation ≤ 500 ms
Standard filtered query ≤ 200 ms
UI interaction response ≤ 100 ms
Animation frame rate ~60 FPS (with effects)
Reduced-motion mode 0 decorative animation
Low‑performance auto disable Effects disabled on lower‑end machine 29. Future Enhancements (Technology)
Plugin API using dynamic loading (Rust libloading or WASM).

Desktop notifications via Tauri notification plugin.

Localization infrastructure (react-i18next).

High‑performance backend storage (e.g., switch to RocksDB for message queue).

Additional MQTT broker features (clustering) if needed.

Optional cloud sync (with user consent).

As performance improves, more React Bits components may be added with the same isolation pattern.

Encryption key backup/export.

User-selectable database location.

Performance Mode (separate from Reduce Motion) with detailed controls.

30. Open Questions (Technology)
    Resolved Open Questions (final):

# Question Final Decision

1 MQTT broker library Use rumqttd for MVP with internal abstraction; implement missing features internally first.
2 State management Zustand.
3 Testing framework Vitest + Playwright + Rust cargo test.
4 CI/CD GitHub Actions.
5 Code signing Required for release builds (Apple Developer ID + notarization for macOS; Authenticode for Windows).
6 SQLite database location Fixed application-data directory for MVP.
7 Encryption key backup Out of scope for MVP.
8 Next.js static export vs Vite Keep Next.js + TypeScript.
9 Rust async runtime Tokio.
10 Low‑performance device detection Conservative runtime heuristic using navigator.hardwareConcurrency plus other signals; not solely CPU count.
11 React Bits components beyond MVP Post‑MVP only; each requires individual license verification before use.
12 Performance Mode vs Reduce Motion Keep only Reduce Motion for MVP; Performance Mode deferred.
13 rumqttd unsupported features Internal broker abstraction; implement missing capabilities internally first; upstream contribution later.
