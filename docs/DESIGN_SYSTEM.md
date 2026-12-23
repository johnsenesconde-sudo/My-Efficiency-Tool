# REVA design system

Authoritative UI specification for the Efficiency Tool / REVA Real Estate OS. Tokens live in `src/index.css`. Light, dark, and system switching lives in `src/theme.tsx`. Shared layout lives in `src/shell/app-frame.tsx`.

This document describes the Phase 1 visual system. It does not change business rules, authentication, data stores, or automation behavior.

## Identity

REVA is an original enterprise productivity workspace. The global Efficiency identity stays REVA blue, Geist type, and compact border-first surfaces. The interface does not reproduce Apple’s proprietary UI or any third-party website layout.

- Light and dark themes
- Geist typography
- Layered neutral surfaces and precise borders
- REVA blue for global actions, selections, and navigation
- Status color is always paired with an icon and text
- Translucency is not required; navigation uses solid or near-solid surfaces
- 4px spacing scale
- 150–250ms motion, with reduced-motion support

## PurchRock scoped theme

PurchRock branding applies only when Real Estate OS is open and the selected workspace id is `purchrock`. The theme is set with `html[data-workspace="purchrock"]`.

Command Center, Email Assistant, Settings, the sign-in page, and every other Real Estate OS workspace, including Northline, keep the default REVA identity. Switching away from PurchRock removes the attribute so the PurchRock palette cannot leak.

No PurchRock logo file is stored in this repository. PurchRock workspace branding is text-based (`PR` in the module dock, workspace name in the header).

### PurchRock light

| Token | Value |
| --- | --- |
| Background `--desk` | `#F5F7FA` |
| Surface `--surface` | `#FFFFFF` |
| Sidebar `--sidebar` | `#EEF2F6` |
| Primary | `#194A73` |
| Accent | `#1379A5` |
| Text `--ink` | `#162330` |
| Border `--line` | `#DDE4EC` |

### PurchRock dark

| Token | Value |
| --- | --- |
| Background `--desk` | `#0D141D` |
| Surface `--surface` | `#151F2B` |
| Sidebar `--sidebar` | `#111923` |
| Primary fill | `#194A73` |
| Accent / selected text | `#22A4E0` |
| Text `--ink` | `#F1F5F9` |
| Border `--line` | `#293747` |

Dark PurchRock selected text and focus use the sky accent because navy `#194A73` does not meet contrast on the dark surfaces. Primary buttons keep navy fill with white text.

## Typography

| Token | Value |
| --- | --- |
| `--font-sans` | `"Geist Variable", Geist, ui-sans-serif, system-ui, sans-serif` |
| Body | 15px / 1.5 |
| Page title | 22–24px, semibold, tight tracking |
| Section title | 14–15px, medium |
| Meta / labels | 12px, `--ink-soft` |

Import: `@fontsource-variable/geist` from `src/main.tsx`.

## Color

REVA blue remains the global stand-in `#0a84ff` until a master-brief hex is confirmed.

### REVA surfaces

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--desk` | `#f4f5f7` | `#111113` | App canvas |
| `--surface` | `#ffffff` | `#1c1c1e` | Primary panels |
| `--surface-2` | `#eceef2` | `#2c2c2e` | Nested / selected rows |
| `--surface-3` | `#e3e6eb` | `#3a3a3c` | Hover wells |
| `--ink` | `#1d1d1f` | `#f5f5f7` | Primary text |
| `--ink-soft` | `#6e6e73` | `#aeaeb2` | Secondary text |
| `--line` | `rgba(0,0,0,0.08)` | `rgba(255,255,255,0.10)` | Borders |
| `--nav` | `rgba(255,255,255,0.86)` | `rgba(28,28,30,0.88)` | Dock / header |

### Semantic status

Specified status hues are `#22C55E`, `#F59E0B`, `#EF4444`, and `#64748B`. Text and icons use darker or lighter shades so both modes keep readable contrast.

| Token | Light text | Dark text | Fill |
| --- | --- | --- | --- |
| `--status-ok` | `#166534` | `#4ade80` | `#22c55e` |
| `--status-warn` | `#9a3412` | `#fbbf24` | `#f59e0b` |
| `--status-bad` | `#b42318` | `#f87171` | `#ef4444` |
| `--status-inactive` | `#475569` | `#94a3b8` | `#64748b` |

Do not use status color as decoration. Do not use brand color for status. Always show an icon and a text label with the color.

shadcn `--primary` maps to the active brand so existing buttons inherit it.

## Administrative interfaces

Account Administration uses the same REVA surfaces, borders, and focus treatment. Directory rows must be visibly interactive. Primary actions use the brand button. Linking is a security action. Suspension is destructive. Reactivation is recovery. Labels use readable role and status names.

Forgot Password, Check your inbox, Reset password, Recovery link expired or invalid, and Password reset successful use the same centered REVA auth card, labeled fields, full-width primary buttons, and readable status text. Password fields include confirmation, show/hide, and a live policy checklist.

## Spacing

Use the 4px scale: 4, 8, 12, 16, 20, 24, 32.

- Control height: 32px compact, 40px default
- Panel padding: 16px
- Section gap: 16px
- Page gutter: 16px mobile, 16–24px desktop

## Borders, radius, elevation

| Token | Value |
| --- | --- |
| `--radius` | `0.75rem` (12px) |
| Controls | 8–10px |
| Panels | 12px |
| Dock / header | 16px |
| `--shadow-nav` | Soft 8–24px shadow on navigation only |
| `--shadow-panel` | 1px border plus a 1–2px shadow. No glowing borders. |

## Navigation

- Floating compact dock for top-level modules authorized for the signed-in role
- Collapsible contextual sidebar for pages inside the active module, grouped as Operations, Collaboration, Management, and Administration
- Empty groups and unauthorized items are omitted. Clients do not see locked internal modules.
- Header: page context, workspace selector in Real Estate OS, theme control, notifications, user profile
- Narrow screens: floating bottom module dock plus a sheet for contextual pages
- Real Estate OS destinations live in the sidebar. The previous horizontal tab strip is not used.
- Every previous destination remains reachable

## Interaction states

- Hover: `--surface-2`
- Selected / current: brand text or fill, `aria-current="page"`
- Focus: 2px brand outline, 2px offset
- Disabled: 50% opacity, no pointer
- Press: optional 0.98 scale, disabled under reduced motion

## Status language

Always show **Sandbox**. Always show **Mock** or **Connected Test**. Client / VA / CSM switching is a demonstration perspective. It is not production authorization. Connected Test is a local label and does not mean a live integration is connected.

Do not mark a feature operational because its screen exists. Automation cards keep their recorded `testingStatus` and blockers.

## Motion

| Token | Value |
| --- | --- |
| `--motion-fast` | 150ms |
| `--motion` | 180ms |
| `--motion-slow` | 250ms |
| Easing | `cubic-bezier(0.22, 1, 0.36, 1)` |

`prefers-reduced-motion: reduce` disables transitions, transforms, and decorative animation.

## Responsive layout

| Width | Layout |
| --- | --- |
| `< 768px` | Floating bottom dock, sheet sidebar, stacked overview |
| `768–1199px` | Floating dock + collapsible sidebar, two-column overview |
| `≥ 1200px` | Floating dock + sidebar, three-column overview groups |

## Components to reuse

- `src/components/ui/*` (button, badge, sheet, select, skeleton, dropdown)
- `src/components/states.tsx` for loading, empty, and error patterns
- `src/theme.tsx` for light / dark / system and PurchRock workspace scoping
- Existing Real Estate OS selectors: `metrics()`, `visibleNav()`, client-scoped records

Do not duplicate these primitives. Do not invent metrics, trends, or activity.

## Phase 1 surfaces

1. Design tokens and this specification, including the PurchRock scoped theme
2. Global application shell
3. Real Estate OS context toolbar
4. Real Estate OS Overview

Other modules keep their current screens inside the new shell.
