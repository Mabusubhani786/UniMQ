# UniMQ Design System

This is the design specification for UniMQ’s desktop MQTT workbench and its browser companion. The current Next.js scaffold supplies shadcn Base UI, Tailwind, Inter, and Geist Mono. The screens below describe the target experience.

[Product requirements](UniMQ_PRD_v1.0.md) · [Source brief](UniMQ_Requirements.md) · [System architecture](UniMQ_System_Architecture_v1.0.md) · [Platform capabilities](TECH_STACK.md)

## 0. Product scope and design principles

UniMQ helps developers, IoT and integration engineers, administrators, and support operators debug MQTT traffic. The primary journey is to connect securely, subscribe, verify receipt, inspect exact payload bytes, and deliberately publish to a verified destination. History, search, export, and diagnostics help the operator preserve and explain what happened. Success means a complete workflow with accurate broker status, scope isolation, and useful recovery feedback during network or storage failure.

| Actor or boundary | UI access and responsibility |
| --- | --- |
| Desktop operator | Manages local profiles and workspaces and operates all available core screens. Developer, administrator, and support are audience descriptions. They share the same local UI. |
| Browser operator | Uses the companion capability set documented in the tech stack. Narrow web layouts apply to this companion. Native mobile clients have no PRD scope. |
| External broker | Owns authentication, topic permissions and negotiated capabilities. An available control does not imply a broker granted permission. Show broker rejection at the affected operation. |
| External MQTT client | Publishes or receives through the broker. It has no UniMQ management UI. Its traffic may appear as an independent inbound observation. |
| OS user and security services | Own local files, clipboard permissions and the credential vault. Show denial and unlock or permission recovery in context. |
| Later local-services operator | Uses Embedded Broker, Queues, Rules or Scheduled Publishes only once the corresponding desktop capability and policy are enabled. |

F01–F13 are the core release, F14–F17 are approval-gated. Account sign-in, team administration, cloud sync and a general-purpose dashboard have no requirement in this scope. The workbench, profile editor, publish composer and related views below are proposed placements for PRD operations. Recommendations and unresolved policies are called out in §12.

Design every action around its broker and topic scope. Keep transport, broker acknowledgement, observed receipt, and persistence visibly distinct. Preserve original bytes, preserve the operator’s place, and expose a next action when work is blocked. [PRD actors and permissions](UniMQ_PRD_v1.0.md#3-actors-and-permissions)

## 1. Visual theme and atmosphere

Use a matte black frame, blue-black work surfaces, and a warm taupe accent, with smoked glass at the touchpoints users interact with most. The light theme uses frosted porcelain over White Smoke, deep jet text, and stone brown for primary actions. Give glass a fine edge highlight and a soft shadow. Keep the visual weight on topic paths, message timestamps, payloads, and connection health.

Make the workbench dark-first as the visual reference. Honor the system theme and expose Dark, Light, and System in Settings. Use precision, spacing, and a small number of polished surfaces to create depth. Reserve the strongest taupe for the primary action in each task region. Use glass in the toolbar, context cards, short overlays, and task tabs. Keep the topic tree, live table, payload editor, and logs on stable opaque surfaces. Skip hero copy, decoration, luminous glows, and oversized headlines in the operator workspace.

## 2. Color palette and roles

The five ramps below are the supplied palette. The 500 shade is the default for each family. Color values stay exact. Component styles reference semantic tokens so each role stays consistent across screens.

| Family | 100 | 200 | 300 | 400 | 500 / Default | 600 | 700 | 800 | 900 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Black | `#020202` | `#050404` | `#070605` | `#090807` | `#0a0908` | `#423b35` | `#786c60` | `#a89d92` | `#d3cec9` |
| Jet Black | `#070a0c` | `#0d1417` | `#141e23` | `#1b282f` | `#22333b` | `#40606f` | `#608ea3` | `#95b4c2` | `#cad9e0` |
| White Smoke | `#2d3430` | `#596961` | `#899a91` | `#bdc7c2` | `#f2f4f3` | `#f4f6f5` | `#f7f8f7` | `#f9fafa` | `#fcfdfc` |
| Dusty Taupe | `#231d18` | `#473b2f` | `#6a5847` | `#8e765f` | `#a9927d` | `#baa998` | `#ccbeb2` | `#ddd4cc` | `#eee9e5` |
| Stone Brown | `#13100d` | `#262019` | `#393026` | `#4c4133` | `#5e503f` | `#89755b` | `#ab9880` | `#c7baab` | `#e3ddd5` |

| Semantic role | Dark | Light | Use |
| --- | --- | --- | --- |
| Background and foreground | `#0a0908` / `#f2f4f3` | `#f2f4f3` / `#22333b` | Outer frame and primary type |
| Sidebar and editor | `#0d1417` / `#141e23` | `#f7f8f7` / `#fcfdfc` | Topic rail and main work surface |
| Card and popover | `#1b282f` / `#22333b` | `#fcfdfc` / `#fcfdfc` | Grouped settings and raised menus |
| Muted foreground | `#bdc7c2` | `#596961` | Supporting labels and table metadata |
| Primary and primary foreground | `#a9927d` / `#0a0908` | `#5e503f` / `#f2f4f3` | Connect, Subscribe, Publish, and Start export in their own contexts |
| Selected and secondary foreground | `#22333b` / `#f2f4f3` | `#ddd4cc` / `#473b2f` | Active rows, selected view, and quiet actions |
| Decorative divider | `#22333b` | `#bdc7c2` | Hairlines only where spacing already defines the regions |
| Input boundary and focus ring | `#608ea3` | `#40606f` | Visible control outlines and keyboard focus |
| Destructive action and foreground | `#e3ddd5` / `#13100d` | `#393026` / `#fcfdfc` | Labeled destructive confirmation with an icon and explicit verb |

### Status treatments

Status always carries a text label and a distinct icon. Use these background and foreground pairs for compact badges and inline callouts. Reserve the larger destructive treatment for an explicit confirmation.

| State family | Dark background / text | Light background / text | Meaning |
| --- | --- | --- | --- |
| Connected, applied, completed | `#1b282f` / `#95b4c2` | `#cad9e0` / `#22333b` | Check or link icon with a confirmed state |
| Connecting, reconnecting, pending | `#473b2f` / `#eee9e5` | `#ddd4cc` / `#473b2f` | Clock or restrained spinner and the pending action |
| Offline, disconnected, paused | `#0d1417` / `#bdc7c2` | `#f2f4f3` / `#596961` | Disconnect or pause icon and operational scope |
| Failed, unsafe, unknown | `#262019` / `#ccbeb2` | `#eee9e5` / `#5e503f` | Distinct alert or question icon, specific label, and recovery action where available |

The initial contrast checks use opaque sRGB pairs. Dark primary text reads at 6.72:1, light primary at 7.05:1, and light muted text on White Smoke at 5.25:1. Dark focus on Jet Black 500 is 3.67:1. Taupe 500 on White Smoke is 2.68:1 and is suitable only for decoration on that light surface. Verify overlays, component states, and composited colors in actual renders. [WCAG 2.2 reference](https://www.w3.org/WAI/WCAG22/quickref/)

### Layout, depth and motion tokens

| Token group | Values | Usage |
| --- | --- | --- |
| Spacing | 2, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64 px | 4–8 within controls, 12–16 between fields, 24 between groups, 32–48 between page sections. |
| Radius | 0, 4, 8, 10, 12 px and pill | Flush joins, badges, controls, cards, dialogs, and count or status pills respectively. |
| Elevation | E0 none. E1 `0 6px 18px rgb(10 9 8 / 0.14)` light or `/ 0.32` dark. E2 `0 16px 44px rgb(10 9 8 / 0.22)` light or `/ 0.48` dark. | E0 docked panes and tables, E1 menus, E2 modals and sheets. Dark modal scrim uses Black 500 at 60% and light uses it at 40%. |
| Color interaction | Dark primary hover Taupe 600 and pressed Taupe 700. Light primary hover Stone 400 and pressed Stone 300. Secondary hover uses Jet 400 dark and Taupe 900 light. | Keep mapped foregrounds. Use the selected surface and a 2 px accent or check for selection. Give disabled controls a readable muted label and visible reason where needed. |
| Accent and borders | Dark accent Taupe 500 and light accent Stone 500. 1 px control border, 2 px focus ring with 2 px offset. | Accent marks selected and primary states. Use a contrasting inner edge on filled controls if the ring alone is insufficient. |
| Breakpoints | Mobile below 600 px, tablet 600–899 px, laptop 900–1279 px, desktop 1280 px and wider. | Respond to content width; collapse panels before truncating the active destination. |
| Containers | Workbench fluid. Settings and detail pages max 1120 px. Forms max 640 px. Dialogs 440–640 px with 16 px minimum viewport margins. | Keep tables fluid when needed. Set page gutters to 16 / 20 / 24 / 32 px by increasing width. |
| Icons and targets | 16 px standard, 18 px navigation, 20 px modal and status, 24 px empty-state icon. 32 px compact, 36–40 px standard, 44 px touch targets. | Keep icon size independent of hit area. Use Lucide with consistent stroke weight and supporting text for unfamiliar actions. |
| Motion | 100 ms control feedback, 140 ms fades, 180 ms sheets, 200 ms maximum layout transition. Enter `cubic-bezier(0.16,1,0.3,1)` and exit `ease-in`. | Use zero-duration or near-instant state changes with reduced motion. Never animate each incoming row or badge count. |

### Glass materials

| Material | Dark | Light | Placement |
| --- | --- | --- | --- |
| Glass chrome | Jet 300 at 92% opacity, 12 px backdrop blur, 1 px Jet 700 edge at 24% | White Smoke 900 at 94%, 12 px blur, 1 px White Smoke 200 edge at 18% | 52 px shell toolbar and bounded sticky task chrome. Opaque fallbacks are Jet 300 and White Smoke 900. |
| Glass card | Jet 500 at 94%, 14 px backdrop blur, Taupe 600 top edge at 32%, E1 shadow | White Smoke 900 at 96%, 14 px blur, Taupe 500 top edge at 26%, E1 shadow | Broker and workspace summaries, diagnostic metrics, and read-only hover previews. Opaque fallbacks are Jet 500 and White Smoke 900. |
| Glass overlay | Jet 500 at 96%, 16 px backdrop blur, Taupe 700 rim at 28%, E2 shadow | White Smoke 900 at 97%, 16 px blur, Taupe 400 rim at 26%, E2 shadow | Short menus, focused confirmations, and the outside shell of the inspector or composer sheet. Use an opaque interior for forms and scrollable data. |
| Glass tab track | Jet 200 at 88% with a 1 px Jet 600 edge at 40% | White Smoke 700 at 94% with a 1 px White Smoke 200 edge at 18% | Inspector format tabs and other compact task tabs. Reuse the parent surface blur when docked. |
| Selected tab | Opaque Jet 500 with White Smoke 500 text and a Taupe 600 indicator | Opaque Taupe 900 with Taupe 200 text and a Stone 500 indicator | Keep a 2 px selection marker and semibold label, with a separate keyboard focus ring. |

Use only the supplied ramps as tint sources. A shallow top-to-bottom sheen may fade from Taupe 600 at 8% to transparent in dark mode, and White Smoke 900 at 24% to transparent in light mode. Keep that sheen in the edge layer, away from text and input controls. Glass must never reveal recognizable payloads, credentials, or obscured controls. Limit blur to one layer at any screen point, with bounded regions and no animated blur. Use the opaque fallback when backdrop filters are unavailable, when forced colors or reduced transparency applies, or when a device cannot sustain responsive scrolling. Keep focus rings independent of the decorative rim. Use Jet 800 for dark glass focus and Jet 600 for light glass focus, with a 2 px offset on the host surface.

## 3. Typography

Keep Inter for interface text and Geist Mono for exact topic paths, payloads, client IDs, timestamps, and protocol values. Use tabular numerals for metrics and numeric table columns. Show the original value when a cell is truncated, with keyboard-accessible inspection and copy actions. Use medium and semibold weights to create hierarchy within each pane.

Values are size / line height in px. Laptop uses the desktop scale. Keep heading levels semantic even when a smaller visual style fits a dense pane. Keep touch form inputs at 16 px on mobile.

| Role | Font and weight | Desktop | Tablet | Mobile web | Tracking |
| --- | --- | --- | --- | --- | --- |
| H1 page title | Inter 600 | 24 / 32 | 22 / 30 | 20 / 28 | −0.025em |
| H2 major section | Inter 600 | 20 / 28 | 18 / 26 | 18 / 26 | −0.015em |
| H3 pane title | Inter 600 | 16 / 24 | 16 / 24 | 16 / 24 | −0.01em |
| H4 field group or panel title | Inter 600 | 14 / 20 | 14 / 20 | 14 / 20 | 0 |
| H5 compact section | Inter 600 | 13 / 18 | 13 / 18 | 13 / 18 | 0 |
| H6 subsection label | Inter 600 | 12 / 18 | 12 / 18 | 12 / 18 | 0.01em |
| Body and descriptive value | Inter 400 | 14 / 22 | 14 / 22 | 14 / 22 | 0 |
| Buttons, navigation and form labels | Inter 500 | 14 / 20 | 14 / 20 | 14 / 20 | 0 |
| Form inputs | Inter 400 | 14 / 20 | 14 / 20 | 16 / 24 | 0 |
| Table header and data | Inter 600 and 400 | 13 / 20 | 13 / 20 | 14 / 20 | 0 |
| Caption, helper, metadata | Inter 400 | 12 / 18 | 12 / 18 | 12 / 18 | 0.01em |
| Topic, payload and timestamp | Geist Mono 400 | 13 / 20 | 13 / 20 | 13 / 20 | 0 |
| Diagnostic metric value | Inter 700, tabular | 24 / 32 | 22 / 30 | 20 / 28 | −0.02em |

Use `system-ui, sans-serif` and `ui-monospace, monospace` as fallbacks. Keep fonts bundled for desktop. Use weight 700 sparingly for diagnostic values and emphasis. Wrap titles and field errors before changing sizes. Preserve selectable, exact technical text at every width.

## 4. Component styling

Use the app’s shadcn Base UI configuration and Tailwind v4 semantic tokens. Keep the `base-rhea` preset and Lucide icons. Put semantic theme values in the app’s global stylesheet. Reuse installed primitives first. [Component configuration](../unimq-app/components.json) · [Global stylesheet](../unimq-app/app/globals.css) · [shadcn theming](https://ui.shadcn.com/docs/theming)

- **Buttons** use gently rounded 8 px corners, 32 px compact controls in dense toolbars and 36–40 px standard controls. Primary actions carry a verb. Secondary actions use a quiet surface or outline. Icon-only buttons have an accessible name and a tooltip. Confirm retained clears and irreversible actions with the exact broker and topic visible.
- **Panels and tables** use square pane joins and a single divider. Use 10 px corners on standalone settings cards and 12 px on dialogs. Table rows start at 32 px, with a 40 px comfortable option. Selection uses a surface change and a thin leading rule. Sticky headers preserve context while lists scroll.
- **Inputs and forms** use labeled Field groups and inline errors connected to the relevant control. Separate endpoint, authentication, and trust settings. Use native file pickers on desktop. Present imported certificate metadata and its validation outcome. Mask credentials and omit secret values from diagnostics and profile export.
- **Menus and overlays** use shadcn Select, Dropdown Menu, Dialog, Sheet, Tooltip, and Alert Dialog as appropriate. Use the Base UI `render` prop when composing a custom trigger. Give each dialog a title, keep Escape available, and return focus to its trigger. Use a single short diffused shadow for floating surfaces.
- **Feedback** uses inline alerts for conditions that persist and toasts for completed local actions such as Copy. A toast cannot establish a broker acknowledgement or durable write. Loading keeps layout stable. Motion lasts roughly 120–180 ms for purposeful transitions and is removed where possible with reduced motion. Incoming messages never animate the layout.

### Glass cards and tab interactions

- **Interactive glass cards** use 10 px corners, 16–20 px padding, and a steady outline. On a fine pointer, increase the edge contrast and lift the card by up to 2 px over 140 ms. On press it settles back to its original position. Keyboard focus uses the same surface emphasis with a visible ring and zero translation. Touch uses immediate tint feedback. Cards with multiple actions keep separate, labeled controls instead of wrapping those controls in a button. Static metric cards never lift or imply clickability.
- **Hover previews** are read-only glass cards, 272–320 px wide with 16 px padding and 12 px corners. Use a title, at most three concise metadata rows, and an optional visible status label. Show broker name, endpoint and transport when relevant, or a topic’s last seen time and retained count. Open after 180 ms on pointer hover or immediately on keyboard focus. Keep the preview open while moving into it and dismiss it on Escape. Offer the same information via the existing Details action on touch. Keep commands, credentials, and payload previews out of hover content. Use an explicit popover or panel for actions.
- **Glassy tabs** use a single 36 px track on desktop and 44 px touch targets on web. Inset the selected tab 2 px within the track and give it an 8 px radius. Inactive hover uses a quiet Jet 400 dark or Taupe 900 light fill. Pressed feedback uses a tint with zero scale or text shift. Tabs retain full labels and a distinct selected state. When labels cannot fit, scroll the track horizontally and bring the focused tab into view. Preserve the selected payload format while the theme or viewport changes. Use shared Base UI Tabs for keyboard navigation and programmatic state.

### Glass placement by screen

| Existing screen | Premium treatment |
| --- | --- |
| Connections and profile editor | Keep the profile table and form opaque. Give the selected broker context a glass summary and show public broker metadata in a bounded hover preview. Use a faint rim on the profile sheet. |
| Workbench, subscriptions and inspector | Use smoked glass on the shell toolbar and workspace switcher. Give Structured, Raw and HEX the inset glass tab track. Use a quick read-only topic preview and an opaque message grid and payload body. Keep the Workbench title and full active scope visible above the action row. |
| Publish and replay | Frame the review sheet with glass. Keep the broker and topic pinned above an opaque editor and use a solid primary Publish button. |
| History, search and exports | Use a glass saved-search or filter popover and a glass perimeter on export review. Keep results, progress labels, loss warnings and scope summaries on stable surfaces. |
| Workspaces, settings and diagnostics | Use glass on workspace summaries and a small group of metric cards. On diagnostics, keep the time series and log backgrounds opaque and use glass for measured summary values only. |
| Light and mobile web variants | Use warm edge highlights over porcelain in light mode. On mobile, retain a glass top bar and inset tabs with opaque forms and payload content. Use explicit Details controls for information shown on hover in desktop designs. |

## 5. Layout and navigation

Start with a 1440 × 900 desktop reference. Use a 52 px toolbar, a 260–288 px topic pane, a flexible message pane, and a 344–384 px inspector. Let the table claim remaining width. A compact status strip shows the current broker, capture state, and real throughput or a clear unavailable state. Keep one shared filter and search pattern across the workbench.

- **1280 px and wider** shows topics, messages, and the inspector side by side. Dock the inspector as a sibling region. The publish composer opens on explicit action and shows its destination before sending.
- **900–1279 px** keeps the topic and message panes visible. The inspector opens in a titled side sheet that preserves the current row and returns focus on close.
- **Under 900 px** shows one primary work area at a time. Users move from Topics to Messages to Payload using Back and a visible context header. Condense secondary navigation into a labeled menu. At narrow web widths, keep page chrome free of horizontal overflow and allow exact payload bytes to scroll within the payload pane.
- **At every size** retain the broker scope, current topic, selected record, draft content, and history cursor wherever navigation permits. Keep the active broker in view when publishing, clearing, or exporting. Keyboard shortcuts respect active inputs and never send or delete by default.

### Shell and navigation hierarchy

The 52 px toolbar contains the UniMQ mark and workspace selector on the left, the active broker and state in the work area, and contextual controls on the right. Use a 56 px labeled-on-focus rail on wide desktop for **Connections, Workbench, History & Search, Exports, Diagnostics, and Settings**. Workspaces live in the workspace selector and Settings. The command palette is a titled overlay reachable from the toolbar and its configured shortcut. It may navigate and prepare operations. Sending and deleting require their own explicit controls.

Page headers show title, current scope, primary action, and a secondary overflow menu in that order. Use a breadcrumb when the user moves into a nested item, for example `Workbench › Factory broker › Messages › Payload`. Truncate long display paths in the middle, with a way to inspect and copy the exact value. Back closes the current sheet or detail first, restores focus and scroll, then returns to the parent view. Browser Back or closing a composer never submits it. Show later modules only on eligible desktop installations with the policy gate enabled. The broker remains authoritative for publish and subscribe access.

| Viewport | Navigation and content behavior |
| --- | --- |
| Desktop ≥1280 px | Collapsible icon rail, three docked workbench panes and independent scroll areas. Persist user pane widths under the approved workspace policy. |
| Laptop 900–1279 px | Keep Topics and Messages visible. Move the inspector and composer to separate side sheets. Preserve the active scope above the table when a sheet is open. |
| Tablet 600–899 px | Switch between Topics and Messages in one work region, with the inspector as a titled sheet. Use a compact text-labeled menu for secondary destinations. Move dense filters to a sheet and keep active filters summarized above results. |
| Mobile web <600 px | Header with Back, broker, and menu. Stack form fields and present message results as compact rows with topic, time, direction, and status. Use full-width detail and publish views, minimum 44 px touch targets, and a sticky action region above the safe area or virtual keyboard. Ancillary columns live in details. |

Only dense content that needs two-dimensional viewing, such as raw payload bytes or a wide CSV, should scroll within a labeled region. Keep page-level chrome usable at 320 CSS px. All layout variants preserve the same product capabilities and data rules for their platform.

```mermaid
flowchart LR
    Start[Launch or restore workspace] --> Check{Broker profile available}
    Check -->|No| Connections[Connections]
    Check -->|Yes| Workbench[Workbench]
    Connections --> Editor[Profile editor and TLS]
    Editor -->|Save and connect| Workbench
    Workbench --> Subscriptions[Subscriptions and presets]
    Subscriptions --> Topics[Discovered topics and messages]
    Topics --> Inspector[Payload inspector]
    Topics --> Composer[Publish composer]
    Inspector -->|Replay to draft| Composer
    Workbench --> History[History and search]
    History --> Inspector
    History --> Export[Exports]
    Workbench --> Export
    Workbench --> Diagnostics[Diagnostics]
    Start --> Settings[Workspaces and settings]
```

The explorer beside a primary work surface and a separate status strip are familiar patterns in desktop tools. UniMQ applies that hierarchy to topics, messages, and the inspector with its own layout proportions, controls, colors, and typography. [Visual Studio Code interface reference](https://code.visualstudio.com/docs/editing/getting-started/userinterface#basic-layout)

## 6. Screen inventory

All screens are specifications for the PRD’s core release. Labels in examples describe expected states when the corresponding data is available.

| Screen | Visual hierarchy and main action | Required states |
| --- | --- | --- |
| Connections and profile editor · F01–F02 | Simple broker list with name, endpoint, transport, MQTT version, and actual state. **New connection** opens the form. **Save & Connect** identifies the exact profile. Expand authentication, TLS trust, client identity, and session options only as needed. | Empty list, saving, connecting, broker accepted or rejected, reconnect scheduled, invalid or expired certificate, missing key, locked vault, and explicitly selected plaintext transport. |
| Workbench and subscriptions · F03–F04 | Header with workspace and broker context. Filterable topic tree on the left, scoped message table in the center. **Subscribe** opens a small form for filter and QoS. The tree grows from observed traffic, preserving exact topic levels and broker scope. | Disconnected, waiting for first message, no matching topic, pending subscribe or unsubscribe, mixed grant/rejection, live, display paused, capture throttled, and gap in retained data. |
| Payload inspector and copy · F05–F06 | Metadata first, format tabs and selected payload next. Show raw bytes and structured representations, with explicit Copy original, Copy formatted, or Copy path actions. Diff two explicitly chosen messages. | No selection, stale or evicted selection, parsing, unrecognized or invalid input with raw fallback, oversized structured view, diff, and clipboard unavailable. |
| Publish and replay · F07 | Composer shows broker and concrete topic before payload. Then show format, QoS, retain, and validation. Replay loads a reviewable draft. **Publish** sends only after explicit action. | Invalid topic or payload, ready, submitted, sent for QoS 0, acknowledged where applicable, independently observed, failed with reason, and unknown outcome after disconnect. |
| History and search · F08–F09 | Display broker scope first, then topic and payload search, then time, direction, QoS, and retain filters. Use the same message table and inspector. Show pin actions and coverage separately from result count. | Empty history, no matches, partial results, timeout, evicted history, pin limit, and confirmation for scoped clearing. |
| Exports · F10 | List active and previous exports. **New export** asks for broker, scope, format, filters, and destination. Preview the scope before starting. Show records and bytes, then report successful completion or partial output. | Preparing, streaming, stopping, completed, interrupted, partial, disk full, path unavailable, and checkpoint recovery. |
| Workspaces and Settings · F11, F13 | Workspace picker above saved layout and profile selection. Settings groups appearance, shortcuts, history, storage, and import/export. Restore context without publishing. | First launch, restored workspace, missing profile, locked storage, shortcut conflict, and disabled platform capability. |
| Diagnostics · F12 | Broker-scoped connection health, measured throughput, capture coverage, and a chronological redacted log. Show severity and source as text. | Connecting, retries, TLS failure, storage fault, export failure, data gaps, and no events. |

Keep embedded broker, queues, routing rules, and scheduler out of the core navigation until those capabilities are approved and enabled. On the browser companion, present approved WSS destinations, session history, and snapshot download. Make the desktop destinations for custom CA, persistent history, and continuous export clear at the point of need.

## 7. Interaction and accessibility acceptance

- Review against WCAG 2.2 AA. Target at least 4.5:1 for normal text and 3:1 for required control boundaries and focus outlines against their actual adjacent surfaces. Use at least 24 × 24 px pointer targets and prefer 32 × 32 px or larger in the workbench.
- Keep focus visible and unobscured across panes, menus, and sheets. Make pane resizing possible through keys or a menu. Support keyboard navigation through the topic tree and provide named landmarks and table headers. Announce meaningful state transitions and urgent errors without announcing every incoming message.
- Check first launch and the full connect → subscribe → inspect → publish flow in both themes. Verify no data, reconnect, TLS error, paused display, capture gaps, failed publish, unknown publish outcome, and partial export. Keep failure text anchored where the operator acted.
- At 1440, 1024, 768, and 390 px and at 200% zoom, confirm the active broker, current selection, and next action stay reachable. Check reduced motion, keyboard alone, visible focus, and a screen-reader pass. Platform and accessibility checks apply when the screens are implemented.

## 8. Screen-by-screen specifications

Each core screen inherits the page header, keyboard focus, viewport rules, and state patterns in §§4–7 and §10. The local operator is the actor unless a row specifies a different boundary. The capability table in [TECH_STACK.md](TECH_STACK.md#1-deployment-model) determines desktop and browser visibility. Words in quotation marks are proposed UI copy. Backend reason codes determine which message applies.

### 8.1 Connections and profile editor — F01–F02, F11

| Aspect | Specification |
| --- | --- |
| Purpose, access and entry | Default first-run destination. The local operator manages profiles, starts authorized broker sessions, and opens Workbench with the chosen profile. The OS governs access to certificate files and stored credentials. |
| Layout and actions | Header **Connections** with **New connection**. Secondary actions **Import profiles** and **Export profiles**. Table columns Name, Endpoint, Protocol / transport, State, and Last activity or error when available. Row action changes between **Connect**, **Cancel connection**, **Disconnect**, and **Reconnect**. Row menu offers Edit, Duplicate, Export and Delete. Multiple live sessions keep independent states. Selecting a row changes the view. |
| Editor fields | Use three sections. **Broker** includes profile name, host, port, MQTT version, transport, and WebSocket path for WS/WSS. **Authentication and TLS** includes anonymous or broker credentials, trust mode for encrypted transport, CA file/bundle, client certificate/key or supported PKCS#12 identity, and passphrase if needed. **Session and reconnect** includes client ID or generation, keep alive, connection timeout, Clean Session or Clean Start and Session Expiry as appropriate, and reconnect settings. Show credentials masked. Use native dialogs and list public certificate metadata only. |
| Actions and validation | **Save** stores the draft. **Save & Connect** commits valid settings, then connects using that exact profile and revision. Check endpoint, port range, WSS scheme and path, protocol-dependent settings, and missing or incompatible TLS inputs. Show “Port must be between 1 and 65535,” or a field-specific certificate issue. An explicit plaintext choice gets a visible “Unencrypted connection” warning. TLS verification failure offers certificate or host correction. Broker rejection remains on that profile. |
| UI states and navigation | Initial load keeps table structure. Empty “No broker profiles yet” offers New connection. A valid save can be followed by a distinct connection failure. Show Connecting, Connected after MQTT acknowledgement, Reconnecting with a countdown when known, Disconnecting, Disconnected, and Failed with the safe reason. Block conflicting commands while pending. Active edit and delete follow Q11 and surface affected sessions, history, pins, and presets. |
| Responsive and accessible | At laptop size, use the same form in a detail panel or bounded dialog. At tablet and mobile widths, use a full-width editor with section headings and a persistent action footer. Focus the first invalid field after submission, link inline copy to its field, and read certificate columns in natural order. In browser mode, show approved WSS endpoints and session credentials. Point users who need custom CA or mTLS import to desktop. |

### 8.2 Workbench and subscriptions — F03–F04, F08

| Aspect | Specification |
| --- | --- |
| Purpose, access and entry | Open from a saved profile or the Workbench navigation item. Keep broker and connection generation scope visible. Subscription actions require a compatible live session. Broker ACLs determine the outcome. Retained observations may be available offline. |
| Layout | Topic pane with filter, sort, expand/collapse and favorites. Subscription management opens from the context toolbar and stays scoped to this broker. Message pane has current topic, stream mode, **Pause display** or equivalent approved control, and **Publish** for a concrete target. Inspector appears when a row is selected. |
| Topics and messages | A tree node shows exact path on inspection, readable placeholders for empty levels, last seen, latest payload preview, and labeled activity or counts where available. Mark inferred ancestors and observed concrete nodes distinctly. Context actions include Copy path, scoped branch copy/export, favorite or pin, and prepare publish. Message columns are local timestamp, topic, direction, QoS, retain, preview, and bytes. Use verified data for counts and coverage. |
| Subscription fields and actions | **Subscribe** accepts one or more filters and QoS 0/1/2. Show MQTT 5 No Local, Retain as Published, Retain Handling and subscription ID only when supported. Manage presets and current desired filters. Show requested and granted QoS separately when they differ. Unsubscribe exposes pending removal and per-filter result. |
| States and validation | Distinguish “Connect to begin,” “Waiting for messages,” “No matching topics,” “Display paused,” and “Capture gap.” Display received vs retained counts with explicit labels. Validate whole-level wildcards before sending. Mixed SUBACK lists accepted and rejected filters. Reconnect shows intent reconciliation and uncertain results until settled. A stale acknowledgement never supersedes a newer intent. |
| Responsive, accessible and linked | Use a keyboard-operable tree with expanded state and actionable row menus. Tablet/mobile opens Topics, then Messages, then Payload. Preserve selection and scroll when returning. Keep complete topic text reachable on focus and via Copy. A selection can prefill the composer under the draft policy. It cannot send a message. History, Export, and Diagnostics inherit broker scope. |

### 8.3 Payload inspector, diff and copy — F05–F06

| Aspect | Specification |
| --- | --- |
| Purpose and access | Inspect a selected retained or live message and copy an explicitly chosen representation. Accessible from Workbench, History & Search, and later Queue details when available. Resolve actions to the exact selected record and broker. |
| Anatomy and components | Header shows broker, exact topic, time, bytes, direction, QoS and retain where present. Use **Auto** plus manual format selection. Raw is always reachable. Support applicable Text, JSON, XML, YAML, CSV, numeric and boolean views, plus HEX, Base64 or binary inspection. Structured formats use an expandable tree. CSV uses a table. Diff selects two existing message IDs. Schema tools show inferred structure and validation against a selected schema. |
| Main and secondary interactions | **Copy** opens a menu for topic, original text, formatted value, key, property path or lossless binary representation as applicable. JSONPath extraction shows output type and bounds. Branch copy previews included concrete topic paths, broker, selection scope and representation. Raw-byte download goes through Export. **Replay** opens an editable composer with the original bytes. |
| States and copy | “Select a message to inspect.” A bounded loader shows while parsing. Use “Invalid JSON · Raw bytes are available” or the applicable format error. Treat ambiguous detection, duplicate keys, numeric precision, invalid UTF-8, empty, oversized, and evicted payloads explicitly. Schema inference is descriptive. A clipboard failure keeps selection and offers retry. Report bounded extraction or truncation before copying. |
| Responsive and accessible | Dock at desktop, use a titled sheet on laptop, and full-width detail with Back on tablet/mobile. Side-by-side diff becomes a sequential comparison tagged Original and Comparison at narrow widths. Provide keyboard tree traversal and a selectable raw view. Diff additions/removals require labels or markers as well as tint. Render payloads as inert content. |

### 8.4 Publish composer, templates and replay — F07

| Aspect | Specification |
| --- | --- |
| Purpose and access | Prepare or replay an MQTT publish under the selected live broker’s negotiated limits. Open via the Workbench toolbar, a concrete topic, or a selected message. The broker authorizes the send. Use a locked target identity per submitted operation. |
| Layout and controls | Composer header carries broker and connection status. Order fields as concrete topic, format, payload editor, QoS, retain, then compatible MQTT 5 properties. Keep **Publish** near a visible destination summary. Secondary actions include format preview, use or save template/preset, and view publish history. Replaying fills a draft for review. |
| Validation and feedback | Block empty or wildcard publish topics and surface packet limits, format errors, and unsupported options at the relevant field. Preserve exact payload bytes. Protect a dirty draft when the operator selects another topic. Use an explicit review for retained clear or cross-broker replay, subject to Q09. |
| States | Show Ready, Submitting, Submitted, Sent for QoS 0, protocol Acknowledged/Completed for QoS 1/2, Canceled before send, Failed, and Unknown after lost acknowledgement. Show independently received inbound events separately from the publish outcome. Disable repeat submission while the same request is pending. On uncertainty offer **View diagnostics** and a deliberate new send after review. |
| Responsive, accessible and linked | Use side sheet or docked composer on desktop and full-width composition on small screens. Keep broker, topic, and final action visible with the virtual keyboard open. Label editor controls, reveal errors on focus, and let users navigate without trapping Tab in the editor. Back exits the composer with the approved draft behavior. Link outcome to diagnostics and scoped history. |

### 8.5 History and search — F08–F09

| Aspect | Specification |
| --- | --- |
| Purpose, access and entry | Search current retained memory and, where configured, persistent history. Enter from top-level History & Search or from a concrete topic. Scope stays explicit for search, copy, clear, export and pin. |
| Layout and fields | Header carries broker scope, retained time range and any gaps. Filter bar includes topic or MQTT wildcard, payload mode (Text, Regex, JSON property), date range/timezone, QoS, direction, and retain filter where supported. Show applied filters and a Saved searches selector. Table uses the shared message columns, match context and pins. Use stable sort and cursor pagination. |
| Main and secondary actions | **Search** validates query input. Support resetting filters, saving a query, inspecting an exact result, pin/unpin, and exporting the scoped results. **Clear history** shows broker/optional topic, range if applicable, and the approved treatment of pins before commitment. |
| States and copy | Separate “No history available,” “No messages match these filters,” “Some history is unavailable,” and “Search stopped at the configured limit.” Display partial, canceled, outdated and evicted-result states. For invalid regex/JSON paths, keep input and show specific syntax guidance. When pin limits are reached, explain the limit. In memory-only mode, expose the actual supported pin policy. |
| Responsive and accessible | Move advanced filters to a labeled sheet on tablet/mobile, surface active filter count, and keep scope above results. Use header associations and sort announcements, stable focus and a labeled **Load more** or cursor navigation. Date range has typed inputs as well as a picker. Selecting a result opens the shared inspector. |

### 8.6 Exports — F10

| Aspect | Specification |
| --- | --- |
| Purpose and access | Export selected messages, topics/branches, or scoped broker data. Desktop also supports live NDJSON streams to OS-authorized destinations. Browser supports bounded snapshot downloads. |
| Layout and workflow | Header **Exports** with **New export**. Table shows scope, mode, format, destination display name, state, written records/bytes, and last update. Setup dialog orders source → filters/selection → mode/format → lossless or transformed preview → destination. Desktop snapshots show JSON, NDJSON, CSV and applicable raw options. Live mode offers NDJSON, rotation size and supported filters. Use OS picker for file paths. |
| Actions and validation | Primary **Export snapshot** or **Start live export** with review summary. Secondary Preview, Stop, and recovery actions are available only in valid states. Warn on file collisions and require explicit overwrite approval. If raw multi-record export is not approved, limit raw export to a selected payload. |
| States and feedback | Show Preparing, Writing or Streaming, Stopping, Completed, Partial, Interrupted, Failed, and Canceled. Show written, pending, skipped and failed counts only when known. Use indeterminate progress for work without a reliable total. For “Disk full · Export stopped,” preserve existing output and offer an authorized new destination or approved recovery path. Completion requires the actual file outcome. |
| Responsive and accessible | Use a stacked step order at all sizes, with prior selections preserved while navigating. Keep mode, scope, and requested destination in the review. Announce meaningful progress milestones without narrating each record. Link to history selection and redacted diagnostics. |

### 8.7 Workspaces and Settings — F11, F13

| Aspect | Specification |
| --- | --- |
| Purpose, access and entry | Workspace selector in the toolbar manages local profiles, context and layout. Settings exposes application preferences permitted by the platform. Use the OS vault and storage policies for sensitive changes. |
| Layout and controls | Workspace selector shows names, current selection, and **Save workspace** where supported. Settings uses sections Appearance (System, Light, Dark), Keyboard shortcuts, History and storage, and profile/workspace import/export. Group long forms around a 640 px measure. Settings are conventional form controls, with exact scope shown near destructive actions. |
| Primary and secondary actions | **Save changes**, select workspace, preview import, and export portable non-secret settings. Validate proposed conflicts before commit. Import preview lists validation warnings, identity collisions, and unavailable credentials. Recovery from locked or unknown-version storage links to Diagnostics. |
| States and feedback | First launch shows available operations only. Restore progress shows which workspace and profile were recovered. Mark missing profile and locked vault explicitly. Show “Shortcut already in use” next to the conflicting binding. Explain whether session-only fallback is available. Restoring a workspace never sends a publish, and reconnect follows Q04. |
| Responsive and accessible | Replace section sidebar with a section list on narrow screens. Use radio or segmented choices for theme, discoverable shortcuts, field error summaries and a visible Save action. Return from Settings to the prior working context. |

### 8.8 Diagnostics — F12

| Aspect | Specification |
| --- | --- |
| Purpose, access and entry | View from top-level navigation or contextual **View diagnostics** links. Operators inspect local redacted evidence. Diagnostics use actual telemetry and expose no logging of secrets or default external reporting. |
| Layout and data | Broker selector, connection status and TLS verification first. Show endpoint, protocol, reconnect attempts and safe last reason. Then show a measured receive/send throughput trend with time window and units (messages/s or bytes/s). Use an inline summary table for counters and a bounded event table for timestamp, severity, category, scope and correlation ID. |
| Interactions, validation and states | Filter local events by scope, severity and time. Copy reviewed redacted details. Show opt-in export preview only if the PRD’s diagnostic export recommendation is approved. Distinguish unavailable metric, no events, disconnected, retrying, TLS error, parser/storage limits, capture gaps and interrupted export. Avoid inferred latency or filled gaps. |
| Responsive, accessible and linked | Stack health summary, trend and events at small widths. Provide a keyboard-readable data view for charts and concise time-window description. Alerts link back to the affected connection, export or settings panel with stable context. |

### 8.9 Future desktop screens — F14–F17

These are conditional specifications for later work. Visibility requires the affected capability gate and an approved policy. Each screen uses the shared shell, filters, forms, tables, notifications and responsive breakpoints. External clients interact through MQTT. They have no management access.

| Module and access | Entry, content and actions | States, validation and navigation |
| --- | --- | --- |
| **Embedded Broker** · F14, Q13. Local operator under listener policy. | Open from the gated desktop module. Show listener endpoint and actual state first, then connected clients and measured traffic. **Configure listener** exposes bind address, port, and approved TLS/auth settings. Primary **Start broker** or **Stop broker** follows actual lifecycle state. | Show stopped, starting, listening, stopping, failed, port conflict, and blocked exposure. Prefer loopback as the proposed starting point. Show exact bind scope, validate listener conflicts, and require the approved TLS/auth/ACL controls before offering network exposure. Route logs to Diagnostics. |
| **Queues** · F15, Q14. Local operator under approved service rules. | Queue list shows identity, state, depth, bytes and caps. **Open queue** shows entries with source broker/topic, time, and outcome. Reuse the Payload inspector for selected entries. Expose create/configure and queue clearing only within approved policy. | Distinguish empty, unavailable, full, loading and paused when supported. Any clear requires the exact queue name and scope. Keep ordering, TTL, consumer acknowledgements, dead-letter and retry controls gated by Q14. Link route attempts to Rules. |
| **Rules** · F16, Q14. Local operator with configured source and destination queue. | List name, source broker, topic filter, destination and enabled state. **New rule** or **Edit rule** opens a form for scoped topic and approved payload predicates plus target queue. Approved sample test is a preview. Enable commits the validated revision. | Invalid topic/predicate, missing or full target, disabled, match, no match and failed enqueue are distinct. Show a safe validation reason beside the failed predicate or target. A stale revision cannot silently act on another destination. Link tracked outcomes to Queues and Diagnostics. |
| **Scheduled Publishes** · F17, Q15. Local operator under scheduler policy. | Show target broker/topic, due time and timezone, QoS and actual state. **Schedule publish** reuses validated composer inputs plus date/time. Details link to the publish operation and separately observed receipt. **Cancel** is available while the job may be canceled under policy. | Distinguish waiting, claimed/in progress, completed, failed, canceled and unknown. Explain blocked cancellation and disconnected broker. Handle ambiguous local times according to policy. Keep recurrence, retries, missed jobs and background behavior gated. Link to Publish and Diagnostics. |

At narrow widths, all approved future detail/edit views use full-width flow and put scope and current state first. Label client, entry, and job rows with their stable identity or accessible human equivalent. Never use counters or chart colors as the only evidence of successful routing or publishing.

### Workflow acceptance traceability

| PRD workflow | Screen sequence | Visible acceptance evidence |
| --- | --- | --- |
| E2E-01 | Connections → Workbench → Subscriptions → Publish → Inspector | Broker handshake, per-filter result, publish outcome and independently received bytes under the right broker. |
| E2E-02 | Embedded Broker → Diagnostics | Started listener, controlled client traffic and a truthful stopped state. Later. |
| E2E-03 | Rules → Queues → Inspector | Scoped match creates inspectable entry. Nonmatch or failure remains distinguishable. Later. |
| E2E-04 | Scheduled Publishes → Publish outcome → Diagnostics | Due job targets the configured broker and reports actual outcome. Later. |
| E2E-05 | Workbench → History | Latest 50 of 60 for the example policy, with independent pins and exact bytes. |
| E2E-06 | Workbench → Exports | Matching NDJSON records, counts, stop and final file status. |
| E2E-07 | History & Search → Inspector | Scoped wildcard and payload query, stable paging and exact selection. |
| E2E-08 | Launch → Workspace → History | Saved selection, metadata and eligible history restored. Connection and outbound state are evaluated independently. |
| E2E-09 | Topic tree → Composer → Inspector | Exact broker/topic prefilled, deliberate send and independently observed arrival. |

The release-critical E2E-S01–S08 cases include TLS trust and vault errors, simultaneous broker isolation, unsafe payload handling, disk-full and restore, load and known gaps, credential redaction, session reconciliation, and native platform permissions and keyboard operation. Use these flows and the per-screen states as review fixtures. [PRD release acceptance](UniMQ_PRD_v1.0.md#7-end-to-end-business-workflows-and-release-acceptance)

## 9. Component library and variants

| Component | Appearance, dimensions and variants | Behavior and adaptation |
| --- | --- | --- |
| Button and action group | 32 px compact, 36–40 px standard, 44 px touch. Primary, outline, quiet, destructive, icon-only and pending. | Primary has a single main verb. Pending shows a small spinner and prevents duplicate submits. Use Button Group for grouped toolbar actions; wrap on tablet and keep the principal action visible. |
| Field, input and editor | Labeled Field group with 36 px desktop input, 44 px touch input, 8 px radius. Default, focus, invalid, disabled, read-only, and masked variants. The payload editor starts at 160 px high with optional wrapping. | Attach errors and help to the control. Use the correct input type, maintain selection and exact values, and preserve invalid values for correction. Include separate path selection and reveal controls only where appropriate. Stack field rows at narrow widths. |
| Select, combobox and date range | Match input height and radius. Menus use E1, selected checkmark, minimum 32 px rows and 44 px touch rows. Date-range input shows start, end, and timezone. | Use Select for bounded options and Combobox for search. Menus open within the viewport, scroll, and support keyboard navigation. Dates can be typed. Use presets only when they match the approved timezone semantics. |
| Card, metric and information panel | 10 px standalone cards with 16–24 px padding. Use the glass card material on context and metric summaries. Docked panes have square joins and opaque fills. | Use the prescribed lift and focus states on cards that open details. Static metrics remain stable and retain their value, unit and time window. |
| Table, tree and pagination | 32 px compact, 40 px comfortable, 44 px touch rows. Use a sticky header, tabular numbers, explicit sort affordance and selected surface. Cursor paging has Previous/Next or Load more as the data contract allows. | Use native table semantics for tabular data. Use interactive tree semantics for traversable topics. Keep keyboard focus, record IDs and selection stable under incoming events, filtering and virtualization. Show count or coverage only when known. On small screens move secondary columns into the detail view. |
| Tabs, rail and breadcrumbs | 36 px desktop or 44 px touch glass tabs, 32 px breadcrumb hit area and 56 px desktop rail. Selected tab has an opaque inset fill and 2 px indicator. | Tabs switch peer views within one task. Keyboard follows the component’s tab interaction model. Breadcrumbs navigate to actual parent views. On phones use Back and a clear current title. Rail and navigation menus expose a programmatic current state. |
| Dialog, alert dialog and sheet | E2 elevation, a 12 px corner radius, and title, body and action footer. Dialogs 440–640 px. Desktop inspector or form sheet 360–480 px when the window permits. | Dialogs block only their immediate task and have explicit close/cancel. Confirm irreversible operations in Alert Dialog, defaulting focus to the safe action. Trap focus in modal contexts, restore triggering focus, and use a full-width presentation at small widths. |
| Tooltip and popover | Compact tooltip with 8–12 px padding and E1 elevation. Popover max 320 px for filters or metadata, with bounded scrolling. | Tooltips supplement visible or accessible control names and open on focus and hover. Essential information stays discoverable by touch and keyboard. Popovers can be dismissed and recover focus. |
| Hover preview card | 272–320 px, 16 px padding, 12 px corners, glass card tint and quiet edge. | Read-only preview with stable scope and keyboard dismissal. The Details action provides equivalent touch access. |
| Status badge, alert and progress | 20–24 px badge with icon and label. Banner with 12–16 px padding and semantic text pair. Use a labeled 4 px progress track or a small spinner for indeterminate tasks. | Status label and icon explain meaning. Inline alert persists alongside the affected item. Report verified counters and actual progress. Toasts for short local feedback should not duplicate important live announcements. |
| Empty state and skeleton | Small 24 px icon only when it improves recognition. Short title, one helpful sentence and a relevant action. Skeletons match the final table, form or tree geometry. | Distinguish empty data from disconnected, filtered, permission-denied and unavailable states. Render loading in place. Skeletons are hidden from assistive technology and have a nearby accessible loading status. |
| Diagnostic chart | One time-series area with direct labels, restrained lines, and 160–220 px height. Use Jet for observed traffic and Taupe for outbound series, differentiated through line style or marker and legend. | Show actual units, timeframe and timezone. Leave unknown intervals as gaps. Include a textual summary/data table and keyboard-readable values. Use responsive tick density and keep the chart optional when a table communicates the same information. |

## 10. Interaction and state rules

| State or transition | Behavior |
| --- | --- |
| Rest, hover and pressed | Rest exposes all necessary affordances without hover. Hover changes the surface or underline for links. Pressed briefly uses the pressed token. Touch shows an immediate pressed state. |
| Keyboard focus and selection | Focus uses the 2 px ring and a contrasting offset against the adjacent surface. Selection uses a persistent leading edge, checkmark or indicator alongside a mapped surface. Keep both visible when a selected item has focus. |
| Disabled or unsupported | Prevent activation and explain its reason in adjacent text when actionable. Hide controls owned by a disabled product module. For a restricted platform capability, show a desktop path where it helps the task. |
| Form validation | Show field-level errors on blur if there is enough input to validate and on submission. Preserve typed values. Map broker or storage failures to contextual error copy and recovery, and place a concise summary at the top of a long form. |
| Confirmation | State the operation, target broker/topic/queue or export destination, and irreversible effect. Use a specific final verb such as Clear history or Delete profile. Required safety policy takes priority over shortcut convenience. |
| Async success and failure | Keep local save, broker acknowledgement, independent receipt, and disk completion separate. Display submitted, accepted, failed, unknown and incomplete results close to the initiating control. Retain the failed scope and reviewed input for permitted retries. |
| Progress and refresh | Use skeletons for initial loading, a local spinner for a pending action and indeterminate progress for exports without totals. Announce state changes and material errors. Keep current content and scroll position on background refresh. |
| Keyboard and touch | Use logical tab order, arrow keys for tree and component-native list navigation, Escape to dismiss overlays, and Enter only for the focused action. Choose a configurable command palette binding and detect conflicts. Expose drag or resize alternatives and keep essential actions out of hover-only menus. |
| Accessibility QA | Test both themes at 200% zoom and narrow reflow, with keyboard alone, reduced motion, and screen readers on qualified platforms. Normal text target is 4.5:1, large text 3:1, required non-text boundaries 3:1. Preserve visible focus and 24 × 24 px minimum pointer targets, using 44 px touch controls for mobile. Test contrast and product behavior in every real component state. |

## 11. Implementation and consistency checklist

### Implementation guidance

- Use the existing React/Next.js App Router project, shadcn Base UI and Tailwind CSS v4. Define palette values once in the theme and expose semantic pairs through CSS variables. Keep generic controls in the existing UI layer and compose shared workbench features from the same primitives. Read the installed API before adding an individual component. [shadcn theming](https://ui.shadcn.com/docs/theming) · [Base UI Button](https://ui.shadcn.com/docs/components/base/button)
- Give the shell, broker context, topic tree, message table, Payload inspector, status treatment and scoped filter state one shared implementation each. Treat scope, pending state, active row ID, cursor, and capabilities as typed inputs supplied by the platform adapter. Core commands own validation and permissions. Browser and desktop share presentation and use their supported adapters.
- Use CSS transitions for the specified times. Reuse the existing shadcn card, popover and tab primitives as applicable. Put the glass tokens in the shared theme and start with opaque fill before applying supported backdrop blur. Limit transitions to tint, opacity, and the small card lift. Keep effects out of virtualized rows. No additional animation or visual-effect dependency is required.
- Keep timestamps, counts and protocol outcomes tied to authoritative events and preserve unknown or missing data. Batch live presentation changes, virtualize or page large collections, load payload parsing on demand, and keep the UI responsive during ingestion. The approved platform handles storage, networking, clipboard and filesystem boundaries. [Runtime contracts](UniMQ_System_Architecture_v1.0.md#5-command-event-and-concurrency-architecture)
- Use existing Lucide icons for actions, selected states and empty states. Illustrations are optional in genuine first-use empty states only when they explain the next action. Keep content readable without the visual. No stock imagery is required for the PRD workbench.

### Design review checklist

- [ ] Each visible control maps to a PRD feature and an available platform capability.
- [ ] Broker scope is visible during subscribe, send, replay, clear and export. Actions use stable identities and preserve exact topic paths.
- [ ] The correct theme roles are present and the floating layer, error and focus states meet contrast requirements at actual rendered colors.
- [ ] Dark and light glass surfaces pass contrast against both the brightest and darkest allowed backgrounds. Opaque and forced-color fallbacks preserve hierarchy. No underlying text is readable through an overlay.
- [ ] Hover cards have focus and touch equivalents. Tabs preserve full labels, keyboard focus, and clear selection. Review live scrolling with a glass sheet open and repeat with reduced motion.
- [ ] Current-state, empty, loading, partial, failure, disabled and recovery states use the shared patterns.
- [ ] Desktop, laptop, tablet and mobile web layouts maintain navigation and safe task completion. Check at 1440, 1024, 768 and 390 px, plus 320 px reflow.
- [ ] Table, tree, chart, inspector and modal journeys work with keyboard and assistive technology. Check screen reader output, reduced motion and focus return.
- [ ] Operational states match real evidence in E2E-01/05/06/07/08/09 and E2E-S01–S08. Later E2E-02/03/04 remain release-gated.
- [ ] PRD decisions with unresolved data handling or operational semantics have an approved answer before exposing the affected control.

## 12. Open requirements and design assumptions

| PRD decision | Implementation question | Design until resolved |
| --- | --- | --- |
| Q01–Q02 · TLS trust and certificates | Trust-mode combinations, file encodings and bundles, revocation and warning timing. | Show system trust or per-profile CA and supported identities. Retain verification and avoid controls for unqualified modes. |
| Q03 · Data protection | Session-only fallback, unlock, secret persistence, backup and recovery policy. | Preserve the locked store, explain its state and hide fallback unless approved. Browser credentials and history are session-scoped per the tech-stack baseline. |
| Q04 · MQTT session | Defaults, startup reconnect, shared subscriptions and retry behavior. | Show actual reconnect and restore status. Hide shared subscriptions and automatic startup behavior until qualified. |
| Q05–Q06 · Capacity and history | Approved quotas, retention, pin behavior, clearing and pause semantics. | Label the actual storage mode, history coverage and capture or display pause. Treat the PRD’s 50-of-60 scenario as acceptance under that policy, with no universal capacity promise. |
| Q07–Q08 · Payload and query | Precision, duplicate keys, schema dialect, supported formats, query grammar, timezone and cursor semantics. | Keep raw access available and display the chosen parser/query mode. Show unsupported or incomplete results explicitly. |
| Q09 · Publish | MQTT 5 support matrix, template semantics, replay/clear review and offline behavior. | Expose negotiated properties and deliberate draft review. Keep offline send unavailable unless approved. |
| Q10 · Export | Format versioning, path collisions, transform limits, rotation and restart recovery. | Use approved formats and safe destinations. In previews show whether bytes are transformed, and record unknown, partial and completed outcomes separately. |
| Q11 · Workspaces and profiles | Profile-name collisions, import merging, active edit/delete, draft policy and restart restoration. | Preview impact and preserve unresolved state. Show conflicts and require a deliberate operator choice before destructive changes. |
| Q12 · Release surface | Qualified OS/browser versions, update policy, keyboard shortcuts and performance targets. The PRD core is desktop and the tech stack adds the browser companion. | Treat responsive web workflows as the capability subset in the tech stack. Confirm approved WSS origins, session limits and snapshot compatibility before claiming web release coverage. |
| Q13–Q15 · Later modules | Embedded broker exposure/ACL, queue durability and routing semantics, and scheduled publishing time/retry/background policy. | Keep these modules out of core navigation until approved. Document which controls may be exposed per enabled module based on approved policy. |

The supplied palette is a constraint. The dark-first reference, initial pane dimensions, breakpoints, type scale, navigation placement and component treatments are design decisions to validate in the first rendered screens. PRD classifications and product policies remain governed by the PRD. [PRD decision register](UniMQ_PRD_v1.0.md#122-decisions-requiring-confirmation)
