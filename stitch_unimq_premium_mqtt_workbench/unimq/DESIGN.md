---
name: UniMQ
colors:
  surface: '#0b151a'
  surface-dim: '#0b151a'
  surface-bright: '#313b40'
  surface-container-lowest: '#060f14'
  surface-container-low: '#131d22'
  surface-container: '#172126'
  surface-container-high: '#212b31'
  surface-container-highest: '#2c363c'
  on-surface: '#d9e4eb'
  on-surface-variant: '#d1c4ba'
  inverse-surface: '#d9e4eb'
  inverse-on-surface: '#283237'
  outline: '#9a8f86'
  outline-variant: '#4e453e'
  surface-tint: '#dcc2ab'
  primary: '#dcc2ab'
  on-primary: '#3d2d1d'
  primary-container: '#a9927d'
  on-primary-container: '#3b2c1c'
  inverse-primary: '#6e5b48'
  secondary: '#9ecde4'
  on-secondary: '#003546'
  secondary-container: '#1d4f62'
  on-secondary-container: '#90bfd5'
  tertiary: '#bcc8d5'
  on-tertiary: '#27313c'
  tertiary-container: '#8c97a4'
  on-tertiary-container: '#252f3a'
  error: '#ffb4ab'
  on-error: '#690005'
  error-container: '#93000a'
  on-error-container: '#ffdad6'
  primary-fixed: '#f9dec6'
  primary-fixed-dim: '#dcc2ab'
  on-primary-fixed: '#26190a'
  on-primary-fixed-variant: '#554332'
  secondary-fixed: '#bde9ff'
  secondary-fixed-dim: '#9ecde4'
  on-secondary-fixed: '#001f2a'
  on-secondary-fixed-variant: '#1a4c5f'
  tertiary-fixed: '#d8e4f2'
  tertiary-fixed-dim: '#bcc8d5'
  on-tertiary-fixed: '#121d27'
  on-tertiary-fixed-variant: '#3d4853'
  background: '#0b151a'
  on-background: '#d9e4eb'
  surface-variant: '#2c363c'
typography:
  page-title:
    fontFamily: Inter
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 32px
    letterSpacing: -0.02em
  pane-title:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '600'
    lineHeight: 24px
    letterSpacing: -0.01em
  section-heading:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '600'
    lineHeight: 20px
  body-md:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  body-sm:
    fontFamily: Inter
    fontSize: 13px
    fontWeight: '400'
    lineHeight: 18px
  control-label:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '500'
    lineHeight: 20px
  badge-label:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
  code-md:
    fontFamily: Geist Mono
    fontSize: 13px
    fontWeight: '400'
    lineHeight: 20px
  code-sm:
    fontFamily: Geist Mono
    fontSize: 12px
    fontWeight: '400'
    lineHeight: 16px
  timestamp:
    fontFamily: Geist Mono
    fontSize: 12px
    fontWeight: '400'
    lineHeight: 16px
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 0.75rem
  margin: 1rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 0.75rem
  space-lg: 1rem
  space-xl: 1.5rem
---

## Brand & Style

UniMQ is a dark-first, matte graphite and warm taupe engineering tool designed for messaging infrastructure, topic inspection, and queue diagnostics. Its target audience—backend engineers, SREs, and distributed systems developers—requires a focused, high-density workspace that prioritizes legibility, rapid scanning, and zero visual distraction.

The design system adopts a **Minimalist / Corporate Modern** approach tailored for technical precision:
- **Flat Joined Panes:** The interface relies on structural, edge-to-edge panes separated by restrained 1px hairlines rather than floating cards or heavy drop shadows.
- **No Ornamentation:** Ornamental gradients, ambient glows, decorative cards, and illustrative imagery are strictly prohibited.
- **Iconography:** Meaningful Lucide-style line icons (1.5px stroke) paired with explicit text labels ensure immediate clarity without guesswork.

## Colors

The palette pairs deep matte graphite surfaces with warm taupe accents and muted slate-blue focus states, engineered for prolonged dark-mode use without eye strain.

### Surface & Frame Hierarchy
- **Outer Frame:** `#0a0908` (deepest matte charcoal for window chrome and outer boundaries)
- **Sidebar:** `#0d1417` (primary navigation and topic tree)
- **Work Surface:** `#141e23` (main inspection canvas and pane backgrounds)
- **Card / Elevated Pane:** `#1b282f` (grouped data containers and inline panels)
- **Popover & Selected State:** `#22333b` (active rows, dropdowns, and context menus)

### Text & Interactive Accents
- **Main Text:** `#f2f4f3` (primary labels, headings, and payload content)
- **Muted Text:** `#bdc7c2` (secondary metadata, timestamps, and inactive labels)
- **Primary Action:** `#a9927d` background with `#0a0908` text (high-contrast warm taupe for primary CTAs)
- **Focus Ring:** `#608ea3` (accessible 2px focus indicator for keyboard navigation)

### Semantic Status Badges
- **Connected:** `#1b282f` surface with `#95b4c2` text/icon
- **Pending:** `#473b2f` surface with `#eee9e5` text/icon
- **Blocked & Unknown:** `#262019` surface with `#ccbeb2` text/icon

## Typography

The design system pairs **Inter** for all UI chrome, navigation, and controls with **Geist Mono** for technical data, ensuring clear visual separation between interface actions and system telemetry.

- **UI Hierarchy (Inter):** Page titles are set at `24px` (semibold), pane titles at `16px` (semibold), and interactive controls and body copy at `14px`.
- **Technical Data (Geist Mono):** Topic names, queue identifiers, JSON/code payloads, and timestamps use `Geist Mono` (`12px`–`13px`) with tabular numerals for vertical alignment in logs and tables.

## Layout & Spacing

The layout uses a **fluid multi-pane grid** designed for desktop-first engineering workflows, with purposeful compact spacing to maximize visible telemetry.

- **Pane Architecture:** The outer frame (`#0a0908`) encloses a fixed-width or collapsible sidebar (`#0d1417`) joined directly to the primary work surface (`#141e23`). Panes are separated by `1px` hairlines rather than wide gaps.
- **Compact Rhythm:** Component padding and element gaps follow a tight `4px` (`0.25rem`) base unit. Standard control padding uses `space-sm` (`8px`) vertically and `space-md` (`12px`) horizontally.
- **Responsive Adaptation:** On narrower viewports or tablet screens, secondary inspector panes collapse into tabbed views or slide-over drawers while preserving the `1rem` outer margin.

## Elevation & Depth

Hierarchy is communicated through **tonal surface stepping** and **restrained hairlines** rather than shadows or blurs.

- **Flat Joined Panes:** Adjacent regions (outer frame `#0a0908`, sidebar `#0d1417`, work surface `#141e23`) step subtly in luminance and are divided by `1px` low-contrast hairline borders.
- **No Shadows or Glows:** Drop shadows, ambient glows, and backdrop blurs are omitted to maintain a crisp, matte finish.
- **Popovers & Menus:** Floating menus and dialogs use the `#22333b` surface with a crisp `1px` hairline border to separate them cleanly from the `#141e23` work surface beneath.

## Shapes

The shape language balances technical precision with approachability using controlled, consistent corner radii:

- **Controls (`8px` / `0.5rem`):** Buttons, input fields, select triggers, and list selection highlights use an `8px` border radius.
- **Dialogs & Popovers (`12px` / `0.75rem`):** Modal dialogs, command palettes, and floating popovers use a `12px` border radius.
- **Joined Panes (`0px`):** Structural workspace panes that meet edge-to-edge remain sharp (`0px`) to reinforce the flat, joined architecture.

## Components

All components adhere to the matte graphite palette, `14px` Inter control typography, and Lucide-style line icons paired with explicit labels.

- **Buttons:**
  - *Primary:* `#a9927d` background with `#0a0908` text, `8px` radius, `14px` medium weight. Focus state displays a `2px` `#608ea3` ring.
  - *Secondary / Ghost:* Transparent or `#1b282f` background with `#f2f4f3` text and a restrained hairline border.
- **Status Badges & Chips:**
  - Compact pill or `8px`-rounded badges using `12px` medium text.
  - *Connected:* `#1b282f` background, `#95b4c2` text/icon.
  - *Pending:* `#473b2f` background, `#eee9e5` text/icon.
  - *Blocked / Unknown:* `#262019` background, `#ccbeb2` text/icon.
- **Input Fields:**
  - `#141e23` or `#0d1417` background with a `1px` hairline border, `8px` radius, `#f2f4f3` input text, and `#bdc7c2` placeholder text. Focus shifts the border/ring to `#608ea3`.
- **Lists & Topic Trees:**
  - Dense rows with `Geist Mono` topic names, `#22333b` background for selected items, and `#1b282f` for hover states.
- **Checkboxes & Radio Buttons:**
  - `1px` hairline borders on `#141e23` surfaces; checked states fill with `#a9927d` and `#0a0908` checkmarks.
- **Cards & Inspector Panels:**
  - `#1b282f` surface with `1px` hairline borders, `8px` radius when nested, and zero decorative shadows.