---
name: Matte Porcelain Engineering Workspace
colors:
  surface: '#f4faff'
  surface-dim: '#cadde7'
  surface-bright: '#f4faff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#e7f6ff'
  surface-container: '#def1fb'
  surface-container-high: '#d8ebf6'
  surface-container-highest: '#d3e5f0'
  on-surface: '#0c1e25'
  on-surface-variant: '#4d463e'
  inverse-surface: '#22333b'
  inverse-on-surface: '#e1f4fe'
  outline: '#7e766d'
  outline-variant: '#d0c5ba'
  surface-tint: '#6b5c4a'
  primary: '#463929'
  on-primary: '#ffffff'
  primary-container: '#5e503f'
  on-primary-container: '#d6c3ad'
  inverse-primary: '#d7c3ae'
  secondary: '#436372'
  on-secondary: '#ffffff'
  secondary-container: '#c3e5f7'
  on-secondary-container: '#476776'
  tertiary: '#3f3a35'
  on-tertiary: '#ffffff'
  tertiary-container: '#57514b'
  on-tertiary-container: '#cdc4bc'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#f4dfc9'
  primary-fixed-dim: '#d7c3ae'
  on-primary-fixed: '#241a0c'
  on-primary-fixed-variant: '#524534'
  secondary-fixed: '#c6e8f9'
  secondary-fixed-dim: '#aacbdd'
  on-secondary-fixed: '#001f2a'
  on-secondary-fixed-variant: '#2a4b59'
  tertiary-fixed: '#eae1d9'
  tertiary-fixed-dim: '#cec5bd'
  on-tertiary-fixed: '#1f1b16'
  on-tertiary-fixed-variant: '#4b4640'
  background: '#f4faff'
  on-background: '#0c1e25'
  surface-variant: '#d3e5f0'
typography:
  headline-lg:
    fontFamily: Inter
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 32px
    letterSpacing: -0.02em
  headline-md:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '600'
    lineHeight: 24px
    letterSpacing: -0.01em
  headline-sm:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '600'
    lineHeight: 20px
  body-lg:
    fontFamily: Inter
    fontSize: 15px
    fontWeight: '400'
    lineHeight: 22px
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
  label-lg:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '500'
    lineHeight: 20px
  label-md:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
  label-sm:
    fontFamily: Inter
    fontSize: 11px
    fontWeight: '500'
    lineHeight: 14px
  mono-md:
    fontFamily: Geist Mono
    fontSize: 13px
    fontWeight: '400'
    lineHeight: 18px
  mono-sm:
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
  gutter: 1rem
  margin: 1.5rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2rem
---

## Brand & Style

This design system is built for engineering tools, message-broker consoles, and high-density operational interfaces. Its target audience—software engineers, DevOps practitioners, and systems architects—requires sustained visual comfort during long debugging sessions and immediate legibility across dense telemetry, topic trees, and message payloads.

The aesthetic combines **Minimalism** with **Corporate / Modern** discipline: a calm, matte-porcelain workspace that eliminates visual noise. Rather than floating cards or decorative depth, the interface relies on flat, joined panes separated by restrained 1px hairlines. Every surface, control, and typographic role is engineered to keep focus on live data, topics, and code without ornamental gradients or drop shadows.

## Colors

The palette is anchored in warm matte porcelain and deep slate-charcoal, calibrated for low-glare, high-legibility light-mode workflows:

- **Canvas & Surfaces:** The base application canvas uses matte porcelain (`#f2f4f3`), paired with a slightly cooler sidebar (`#f7f8f7`) and crisp, neutral pane surfaces (`#fcfdfc`).
- **Typography:** Primary text uses deep slate (`#22333b`) for maximum readability, while secondary metadata, timestamps, and muted labels use `#596961`.
- **Primary Action:** Interactive primary controls use warm umber (`#5e503f`) with `#f2f4f3` foreground text.
- **Selection & Active States:** Selected rows, active topic items, and highlighted ranges use `#ddd4cc` with `#473b2f` text.
- **Structural Dividers & Focus:** Joined panes and list rows are separated by 1px hairline dividers (`#bdc7c2`). Keyboard focus rings and active input outlines use `#40606f`.

## Typography

The typographic system pairs **Inter** for all UI chrome, navigation, and controls with **Geist Mono** for technical identifiers:

- **UI Hierarchy:** Page titles use `headline-lg` (24px, SemiBold), pane headers use `headline-md` (16px, SemiBold), and standard controls, buttons, and body copy use 14px (`body-md` / `label-lg`).
- **Technical Monospace:** **Geist Mono** is reserved for message topics, queue names, JSON/code payloads (`mono-md`, 13px), and timestamps or byte-count metadata (`mono-sm`, 12px) to ensure strict vertical alignment in tables and logs.

## Layout & Spacing

The layout follows a **fluid grid** and **joined-pane** architecture designed to maximize usable screen real estate on desktop and tablet viewports:

- **Desktop (>= 1024px):** A persistent left sidebar (`#f7f8f7`, 240px–280px) joins directly to a fluid main workspace (`#f2f4f3` / `#fcfdfc`) divided into resizable split panes separated by 1px `#bdc7c2` hairlines.
- **Tablet (768px – 1023px):** The sidebar collapses into a toggleable drawer, while primary split panes stack or maintain a 2-column fluid grid with `1rem` gutters.
- **Mobile (< 768px):** Panes stack vertically in a single-column flow with `1rem` outer margins and `0.5rem`–`1rem` internal component padding.

## Elevation & Depth

This design system rejects drop shadows, ambient glows, and ornamental gradients in favor of **low-contrast outlines** and **tonal layers**:

- **Flat Joined Panes:** Adjacent workspace regions sit on the same visual plane, delineated strictly by 1px solid `#bdc7c2` hairlines.
- **Tonal Surface Hierarchy:** Depth is communicated through subtle luminance shifts—from the `#f2f4f3` canvas to the `#f7f8f7` sidebar and `#fcfdfc` active pane surfaces.
- **Overlays & Dialogs:** Modal dialogs and popovers remain flat with a crisp 1px `#bdc7c2` border and a subtle backdrop scrim, avoiding heavy elevation shadows.

## Shapes

The shape language is crisp and controlled, balancing utilitarian precision with approachable geometry:

- **Controls & Inputs:** Buttons, text inputs, select menus, and chips use an **8px (`0.5rem`)** border radius.
- **Dialogs & Popovers:** Modal dialogs and floating menus use a **12px (`0.75rem`)** border radius.
- **Joined Panes:** Structural workspace panes, sidebars, and full-bleed tables use **0px** outer radius so they lock cleanly against 1px hairline dividers.

## Components

- **Buttons:** Primary actions use `#5e503f` fill with `#f2f4f3` text, 14px `Inter` Medium, and 8px radius. Secondary buttons use `#fcfdfc` fill with a 1px `#bdc7c2` border and `#22333b` text. Focus states apply a 2px `#40606f` outline.
- **Chips & Badges:** Compact status and topic-tag chips use 8px radius, `12px` `Inter` or `Geist Mono` text, and `#f7f8f7` backgrounds with 1px `#bdc7c2` borders.
- **Lists & Topic Trees:** Dense rows with `0.5rem` vertical padding, separated by 1px `#bdc7c2` hairlines. Selected items use `#ddd4cc` background with `#473b2f` text.
- **Checkboxes & Radio Buttons:** 16px controls with 1px `#bdc7c2` borders, `#fcfdfc` resting fill, and `#5e503f` checked fill with `#f2f4f3` indicator.
- **Input Fields:** `#fcfdfc` background, 1px `#bdc7c2` border, 8px radius, 14px `Inter` text (`#22333b`), and `#596961` placeholders. Focus shifts the border to `#40606f`.
- **Cards & Joined Panes:** Within-pane summary blocks use `#fcfdfc` surfaces with 1px `#bdc7c2` borders and 8px radius, while top-level split panes remain flush with 0px radius.
- **Code & Payload Inspector:** Uses `#f7f8f7` background, `Geist Mono` 13px (`mono-md`), and 1px `#bdc7c2` header/footer dividers for timestamps (`mono-sm`) and copy actions.