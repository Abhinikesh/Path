# Design System Specification

> **Working Product Name:** PathPilot *(centralized in `frontend/src/config/brand.ts` — never hardcoded in tokens, styles, or component internals)*  
> **Source of Truth:** [`frontend/src/styles/tokens.css`](frontend/src/styles/tokens.css) · [`frontend/src/styles/globals.css`](frontend/src/styles/globals.css) · [`frontend/src/components/ui/`](frontend/src/components/ui/)  
> **Quality Benchmark:** Calm, intentional commercial SaaS precision (Linear / Notion / Stripe craft level — never decorative or template-like)

---

## 1. Design Principles

1. **Purpose over decoration:** Every border, tint, shadow, and icon carries functional meaning. No gratuitous gradients, glowing shadows, or filler dashboard cards.
2. **Restrained color hierarchy:** Neutral surfaces dominate the workspace so purple strictly signals brand identity, active state, primary action, and focus.
3. **Accessible by default:** Every foreground/background text pair meets **WCAG 2.1 AA (≥ 4.5:1)**; interactive control boundaries, icons, and progress indicators meet **WCAG 1.4.11 (≥ 3.0:1)**. Color is never the sole carrier of status.
4. **White-label & theme-ready:** Three-tier CSS custom properties (`primitive → semantic → layout/component`) decouple visual identity from components and prepare clean dark-mode mapping later.
5. **Tactile restraint:** Transitions stay crisp (`120–240ms`), respect `prefers-reduced-motion`, and never bounce or distract.

---

## 2. Color System

All hexadecimal values live exclusively inside [`tokens.css`](frontend/src/styles/tokens.css). Components consume semantic tokens (`bg-canvas`, `text-fg-secondary`, `border-control`, `bg-accent-soft`, etc.).

### Brand & Accent Palette
| Token | Hex | Role | Contrast Verified |
| :--- | :--- | :--- | :--- |
| `--accent-primary` | `#7138D8` | Primary buttons, active indicators, focus ring, selected node outline | `6.44:1` with `#FFFFFF` (AA) |
| `--accent-primary-hover` | `#5F2AC0` | Primary hover, strong brand text on lavender | `8.14:1` on `#FFFFFF` (AAA) · `7.12:1` on `#F3EDFF` (AAA) |
| `--accent-primary-active` | `#4C1D9E` | Primary pressed state | — |
| `--accent-deep` | `#35105F` | Landing left-panel surface, high-contrast brand ink | `15.10:1` with `#FFFFFF` (AAA) |
| `--accent-violet` | `#8B4DE8` | Subtle ambient highlight inside brand panel only | `4.86:1` on `#FFFFFF` (AA) |
| `--accent-soft` | `#F3EDFF` | Active sidebar item, milestone/brand badge background | `5.64:1` with `#7138D8` (AA) |
| `--accent-soft-hover` | `#E8DFFF` | Soft button hover, `::selection` highlight | `11.81:1` on `#35105F` (AAA) |

### Neutrals (Surfaces, Text & Borders)
| Token | Hex | Role | Contrast Verified |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` / `--bg-surface` | `#FFFFFF` | Primary workspace canvas, cards, inputs, dialogs | — |
| `--bg-subtle` | `#F8F8FB` | Sidebar, canvas backdrop, segmented track, subtle wells | — |
| `--bg-muted` | `#F2F1F6` | Progress track, disabled surface, neutral pills | — |
| `--text-primary` | `#17151D` | Headings, body text, task titles | `18.08:1` on `#FFFFFF` (AAA) · `17.06:1` on `#F8F8FB` (AAA) |
| `--text-secondary` | `#635F6E` | Supporting copy, inactive nav items *(refined from `#777482` for headroom on tinted surfaces)* | `6.19:1` on `#FFFFFF` (AA) · `5.84:1` on `#F8F8FB` (AA) |
| `--text-muted` | `#747080` | Captions, metadata, placeholders | `4.80:1` on `#FFFFFF` (AA) · `4.53:1` on `#F8F8FB` (AA) |
| `--border-subtle` | `#ECEAF2` | Internal card/list hairlines | Decorative divider |
| `--border-default` | `#E9E7EF` | Panel dividers, card outlines | Structural divider |
| `--border-strong` | `#D5D2DF` | Hovered secondary button/card outline | Hover reinforcement |
| `--border-control` | `#8E8A9B` | Inputs, selects, checkboxes, radios, dropzone | `3.36:1` on `#FFFFFF` (AA non-text) |
| `--scrollbar-thumb` | `#8F8B9C` | Native scrollbar thumb on `#F8F8FB` | `3.12:1` (AA non-text) |

> **Why `#635F6E` instead of `#777482` for secondary text?** `#777482` scores `4.56:1` on pure white, leaving almost zero margin and falling below `4.5:1` on `#F8F8FB` and `#F3EDFF`. Shifting secondary text to `#635F6E` maintains a quiet neutral tone while comfortably passing AA across all workspace surfaces.

### Semantic Feedback Tokens
| State | Indicator / Solid | Text Token | Tinted BG | Border | Contrast Verified |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Success** | `#21966B` (bar/check) · `#197B58` (solid btn) | `#146949` | `#ECFDF5` | `#A7E3C9` | `3.72:1` icon · `5.23:1` solid btn · `6.34:1` tint text |
| **Warning** | `#D99A36` (dot) · `#B87814` (icon) | `#85540B` | `#FFF8EB` | `#F3D295` | `3.66:1` icon · `6.08:1` tint text |
| **Error** | `#D94B55` (icon/border) · `#C43844` (destructive btn) | `#A62631` | `#FEF1F2` | `#F4BCC1` | `4.13:1` icon · `5.25:1` solid btn · `6.48:1` tint text |
| **Info** | `#3A6FC4` | `#1E4F9C` | `#EEF4FD` | `#BFD4F6` | `7.16:1` tint text |

*(Solid `#D94B55` with white text was `4.13:1`, below AA — refined destructive button fill to `#C43844` for `5.25:1`. Raw `#D99A36` on white was `2.43:1` — reserved for soft fills paired with dark text/borders.)*

### Roadmap Category Indicators
All 8 categories share one quiet visual weight (low-saturation tinted fill + subtle border + deep AA/AAA text):

| Category | Background | Foreground | Border | Ratio |
| :--- | :--- | :--- | :--- | :--- |
| Learning | `#F3EDFF` | `#5A2CB8` | `#DDD0FB` | `7.39:1` (AAA) |
| Daily Routine | `#ECFAFA` | `#0F6A6E` | `#BFE5E6` | `5.93:1` (AA) |
| Academic | `#EEF4FD` | `#1E4F9C` | `#C6DAF7` | `7.16:1` (AAA) |
| Software Project | `#F2F1F6` | `#3B3749` | `#D8D5E2` | `10.22:1` (AAA) |
| Business Plan | `#FFF8EB` | `#85540B` | `#F0D7A2` | `6.08:1` (AA) |
| Fitness | `#ECFDF5` | `#146949` | `#B3E5CF` | `6.34:1` (AA) |
| Travel | `#FDF2F5` | `#9F3C5A` | `#F2CBD7` | `5.87:1` (AA) |
| General | `#F5F4F8` | `#524E5E` | `#DFDCE8` | `7.35:1` (AAA) |

---

## 3. Typography System

### Typeface Evaluation: Inter vs. Geist
| Criterion | Inter Variable *(Selected)* | Geist |
| :--- | :--- | :--- |
| Dense UI legibility (`11–13px`) | Exceptional x-height and open apertures across macOS/Windows/Android | Clean on Retina, slightly tighter tracking at small sizes |
| Numerals & progress metrics | Native `tabular-nums` + crisp fractions | Good `tabular-nums` |
| Glyph & i18n coverage | Extensive Latin, Greek, Cyrillic, math/symbols | Smaller international set |
| Cross-platform parity | Matches Android/Kotlin Compose font choices cleanly | Primarily web/Vercel ecosystem |

- **Primary UI Font:** `Inter Variable` (self-hosted via `@fontsource-variable/inter` — zero external CDN dependency, zero CLS).
- **Monospace Accent:** `JetBrains Mono Variable` (`@fontsource-variable/jetbrains-mono`) strictly for durations, keyboard shortcuts, IDs, and structured export snippets.

### Type Scale
| Utility Class | Token | Size | Weight | Line Height | Tracking | Usage |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `.type-display` | `--text-display-size` | `clamp(32px, …, 44px)` | `700` | `1.1` | `-0.03em` | Landing hero headline |
| `.type-h1` | `--text-h1-size` | `24px` | `600` | `1.25` | `-0.025em` | Page / roadmap title |
| `.type-h2` | `--text-h2-size` | `18px` | `600` | `1.35` | `-0.015em` | Dialog title, major section heading |
| `.type-h3` | `--text-h3-size` | `15px` | `600` | `1.4` | `-0.01em` | Card title, panel heading |
| `.type-body` | `--text-body-size` | `14px` | `400` | `1.55` | `-0.005em` | Default prose, descriptions, notes |
| `.type-secondary` | `--text-secondary-size` | `13px` | `400` | `1.5` | `0` | Helper descriptions, subtitles |
| `.type-label` | `--text-label-size` | `13px` | `500` | `1.35` | `0` | Form labels, nav items, buttons |
| `.type-caption` | `--text-caption-size` | `12px` | `400` | `1.4` | `0` | Field hints, timestamps, node subtitles |
| `.type-meta` | `--text-meta-size` | `11px` | `500` | `1.35` | `0.02em` | Section kickers, uppercase labels, estimates |

Always apply `.tabular-nums` to percentages, durations, counts, and progress metrics.

---

## 4. Spacing, Layout & Responsive Grid

All spacing follows a strict **4px base unit** (`--space-1` = `4px`, `--space-2` = `8px`, `--space-3` = `12px`, `--space-4` = `16px`, `--space-5` = `20px`, `--space-6` = `24px`, `--space-8` = `32px`, `--space-10` = `40px`, `--space-12` = `48px`, `--space-16` = `64px`, `--space-20` = `80px`).

### Layout Constants
| Token | Value | Purpose |
| :--- | :--- | :--- |
| `--layout-sidebar-w` | `256px` | Left workspace navigation sidebar |
| `--layout-sidebar-collapsed-w` | `64px` | Optional collapsed icon rail |
| `--layout-details-w` | `360px` | Right task/node inspector panel |
| `--layout-topbar-h` | `56px` | Workspace header bar |
| `--layout-content-max` | `1200px` | Readable max container width for settings/list views |
| `--layout-page-pad` | `24px` | Standard page/workspace horizontal margin |
| `--layout-card-pad` | `20px` | Default card padding |

### Responsive Breakpoints
- **Desktop (`≥ 1280px`, primary target):** Persistent 3-column workspace (`256px` sidebar + fluid canvas + `360px` right inspector).
- **Laptop (`1024px – 1279px`):** Persistent sidebar (`240–256px`); right inspector docks or slides over smoothly when a node is selected.
- **Tablet (`768px – 1023px`):** Sidebar collapses to drawer; List/Timeline default cleanly; inspector opens as sheet/drawer.
- **Mobile (`< 768px`):** Single-column layout, stacked auth page (compact brand header above auth form), bottom-sheet/modal task details, touch targets ≥ 40px where practical.

---

## 5. Radius, Elevation & Z-Index

| Radius Token | Value | Used For |
| :--- | :--- | :--- |
| `--radius-xs` | `4px` | Checkboxes, tiny markers |
| `--radius-sm` | `6px` | Segmented active pill, tooltip, milestone tag |
| `--radius-md` | `8px` | Buttons, inputs, sidebar items, segmented rail |
| `--radius-lg` | `12px` | Cards, roadmap nodes, dropdowns, popovers, dropzone |
| `--radius-xl` | `16px` | Dialogs, auth card, landing visual frame |
| `--radius-full` | `9999px` | Badges, completion circles, progress bars |

**Elevation Scale:** Neutral-tinted (`rgb(23 21 29 / …)`), crisp and restrained — never neon glow.
- `--shadow-xs`: cards, buttons, segmented active tab
- `--shadow-sm`: tooltips, raised chips
- `--shadow-md`: dropdown menus, popovers, selects
- `--shadow-lg`: modal dialogs, floating overlays
- `--shadow-focus`: `0 0 0 3px rgb(113 56 216 / 0.18)` focus halo

**Z-Index Layers:** `base (0)` · `sticky (20)` · `header (30)` · `sidebar (40)` · `popover (50)` · `dialog (60)` · `tooltip (70)` · `toast (80)`.

---

## 6. Component Inventory

All primitives live in [`frontend/src/components/ui/`](frontend/src/components/ui/) and are exported through `index.ts`.

| Group | Components | Key Variants / Notes |
| :--- | :--- | :--- |
| **Brand** | `BrandMark` | `showWordmark`, `tone: 'dark' \| 'light'`, `size: 'sm' \| 'md' \| 'lg'` — reads from `config/brand.ts` |
| **Buttons** | `Button` | `primary`, `secondary`, `soft`, `outline`, `ghost`, `destructive`, `destructiveSubtle`, `inverse`; sizes `sm`, `md`, `lg`, `iconSm`, `icon`, `iconLg`; `loading`, `fullWidth`, `asChild` |
| **Forms** | `Input`, `SearchInput`, `Textarea`, `FileDropzone`, `Label`, `FieldWrapper`, `Checkbox`, `RadioGroup`, `RadioGroupItem`, `Select*` | `border-control` (3.36:1), `:user-invalid` validation styling, `field-sizing: content` + `resize: vertical`, icon-paired error messages, Radix keyboard navigation |
| **Containers** | `Card*`, `Panel`, `Dialog*`, `Popover*`, `Tooltip*`, `DropdownMenu*` | Consistent radius, border, shadow, focus management, backdrop blur on dialogs |
| **Navigation** | `SidebarSection`, `SidebarNavItem`, `Breadcrumb`, `Tabs*`, `ViewSelector` | `aria-current="page"`, segmented `ViewSelector` ready for Mind Map / Timeline / List |
| **Status & Tags** | `Badge`, `CategoryBadge` | 6 feedback variants + 8 semantic roadmap categories |
| **Roadmap** | `CompletionCircle`, `ProgressBar`, `ProgressRing`, `MilestoneIndicator`, `TaskRow`, `RoadmapNodeCard`, `DependencyConnector` | Shape + icon + color status pairing (`todo`, `in_progress`, `completed`, `skipped`), ready for `@xyflow/react` custom nodes |

---

## 7. Landing & Workspace Design Language

### Landing & Authentication (Future Stage)
- **Split-screen composition:** Left deep-purple panel (`.surface-brand-panel`) ≈ 52% desktop width carrying `BrandMark (tone="light")`, `.type-display` headline, concise 2-line explanation, 3–4 tight feature highlights, and a crisp structural preview showing raw input transforming into a structured roadmap.
- **Right authentication panel:** Pure `#FFFFFF` canvas, uncluttered centered column (`max-w-[400px]`), welcome heading, full-width Google sign-in button (`variant="secondary"`), subtle divider, optional email sign-in using `FieldWrapper` + `Input` + `Button (variant="primary")`.

### Roadmap Workspace (Future Stage)
- **Left Sidebar (`Panel side="start" subtle`):** `BrandMark`, primary `New Roadmap` action, `My Roadmaps` section, scrollable saved roadmaps (`SidebarNavItem`), pinned bottom Settings & profile trigger.
- **Central Workspace:** Sticky `56px` header (`Breadcrumb` or title, `CategoryBadge`, `ProgressBar`/`ProgressRing`, `ViewSelector`, Save/Share/Export controls) above `.canvas-dot-grid` (Mind Map) or clean `#FFFFFF` surface (Timeline / List).
- **Right Inspector (`Panel side="end"`):** Selected node title + `CompletionCircle`, description, subtasks (`TaskRow`), prerequisites (`DependencyConnector` / badges), notes (`Textarea`), resources list, metadata footer.

---

## 8. Iconography & Motion Rules

- **Single icon library:** `lucide-react` exclusively (consistent 1.75–2px stroke weight).
- **Icon sizes:** `14px` (`size-3.5`) inline badges/small buttons · `16px` (`size-4`) nav items, inputs, standard buttons · `18–20px` prominent action buttons or empty states.
- **Icon colors:** Inherit contextual text token (`text-fg-muted` at rest, `text-fg` or `text-accent` when hovered/active).
- **Motion discipline:**
  - Micro-interactions (hover, border, active press `scale: 0.98`): `120ms` (`--duration-fast`).
  - Panel/tab switches: `160ms` (`--duration-normal`).
  - Progress bars & ring fills: `240ms` (`--duration-slow`, `--ease-out`).
  - No bouncing loops, parallax gimmicks, or decorative ambient glows.
  - All transitions collapse cleanly under `prefers-reduced-motion: reduce`.
- **Accessibility extras:** Keyboard-only `:focus-visible` outline (`2px solid var(--border-focus)`), native `accent-color`, high-contrast `scrollbar-color` (no `scrollbar-width: thin`), and `@media (forced-colors: active)` fallbacks.

---

## 9. Remaining Design Decisions Before Stage 3 (Landing & Auth UI)

- **Design reference images:** None were attached in the previous turns; if you have specific visual references for the split-screen landing illustration or node card spacing, share them before building the Landing & Auth page.
- **Dark mode:** Semantic token layering is ready; light mode ships first, and `[data-theme="dark"]` can be added in a later milestone without refactoring components.
- **Brand asset:** `BrandMark` ships a minimal geometric branching-path SVG mark that scales cleanly from favicon to hero size; replace only this component when final brand naming/logo is locked.
