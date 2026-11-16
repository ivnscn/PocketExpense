---
name: fintech-liquid-ui
description: >-
  High-craft Fintech PWA UI/UX design system blending Revolut's crisp data hierarchy with Apple's
  Liquid Glass material language. Invoke whenever creating, refactoring, or styling Vue 3
  components, dashboards, transaction feeds, charts, navigation bars, or modals across Mac, iPad,
  and iPhone.
---

# Fintech Liquid UI — Revolut Clarity × Apple Liquid Glass

Build an application interface that feels like a native Apple fintech flagship: immediate numeric clarity, tactile depth, restrained motion, and zero generic "AI dashboard" clutter.

## 1. Anti-Slop Design Invariants (Adapted from TasteSkill)
1. **Zero Violet / Lavender:** NEVER use purple, violet, or indigo gradients, accents, or glows in the app's UI (third-party merchant logos retain their authentic brand colors).
2. **No Scroll-Fade Gimmicks:** NEVER make cards, transaction rows, or charts fade/slide in on scroll (`IntersectionObserver` animations on lists are banned). Data must appear instantaneously.
3. **Quiet, Tactile Micro-Interactions:**
   - Buttons and quick-action pills step subtly on hover (`scale(1.015)`) and compress crisply on active press (`scale(0.97)`).
   - Interactive cards lift at most `1px–2px` on pointer hover (desktop/trackpad only via `@media (hover: hover)`). No 3D tilt effects.
   - Respect `prefers-reduced-motion: reduce` globally.
4. **Zero Placeholder Noise:** Never display "Lorem ipsum", fake user avatars, or redundant subtitles explaining obvious UI elements (e.g., do not put "View your recent expenses below" under a "Transazioni" heading).
5. **Equal Content Edges:** Maintain strict horizontal alignment across cards, headers, and list containers at every viewport width (`390px`, `768px`, `1024px`, `1440px`).

---

## 2. Color System & Apple Liquid Glass Materials

### Palette Strategy (Light & Dark Native)
- **Canvas Background:**
  - Light: `#F4F5F7` (cool off-white, prevents harsh glare and lets translucent glass cards separate cleanly).
  - Dark: `#0B0D10` (deep obsidian charcoal, never pure `#000000` on main canvas so shadows and glass borders remain visible).
- **Primary Accent:** Crisp Fintech Cobalt (`#0066FF` light / `#3B82F6` dark) for primary actions and active states.
- **Semantic Financial Tokens (Desaturated & High-Contrast):**
  - Income / Positive Delta: `#0D9488` (Teal/Emerald) on subtle tinted pill `rgba(13, 148, 136, 0.12)`.
  - Expense / Neutral Outflow: Primary ink color (`#111827` light / `#F9FAFB` dark) — do NOT color every normal expense red; reserve red for budget overruns and destructive actions.
  - Budget Thresholds: `< 75%` Cobalt (`#0066FF`), `75% – 95%` Warm Amber (`#D97706`), `> 95%` Muted Crimson (`#E11D48`).

### Liquid Glass Surface Tokens (Tailwind v4 / CSS Variables)
Apply Liquid Glass **only to floating chrome, navigation bars, modals, and quick-action overlays**—keep dense data cards opaque/semi-opaque for effortless reading:

```css
:root {
  --glass-bg: rgba(255, 255, 255, 0.72);
  --glass-border: rgba(255, 255, 255, 0.65);
  --glass-shadow: 0 8px 32px rgba(15, 23, 42, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.8);
  --card-surface: #FFFFFF;
  --card-border: rgba(15, 23, 42, 0.06);
}

.dark {
  --glass-bg: rgba(24, 28, 36, 0.68);
  --glass-border: rgba(255, 255, 255, 0.16);
  --glass-shadow: 0 12px 40px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.18);
  --card-surface: #14171D;
  --card-border: rgba(255, 255, 255, 0.08);
}

.liquid-glass {
  background: var(--glass-bg);
  backdrop-filter: blur(22px) saturate(180%);
  -webkit-backdrop-filter: blur(22px) saturate(180%);
  border: 1px solid var(--glass-border);
  box-shadow: var(--glass-shadow);
}

```

## 3. Typography & Numeric Precision

- **Font Stack:** `-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Inter", system-ui, sans-serif`.
- **Mandatory Tabular Numerals:** Every currency amount, account balance, percentage, and date MUST include `font-variant-numeric: tabular-nums;`.
- **Hero Balance Formatting:** Display integer euros at full scale (`2.450`) and cents slightly subdued (`0.75` opacity or `0.7em` scale: `,80 €`) just like Revolut's main account card.

## 4. Revolut-Inspired Component Patterns

### A. Hero Balance & Quick Action Cluster

- Centered on iPhone, left-aligned inside a bento card on iPad/Mac.
- Account selector pill at top (`Tutti i conti`, `Conto Principale`, `Carta`) using `GlassSelect` (`variant="pill"`).
- Large hero balance + compact monthly net cashflow badge (`+340,00 € questo mese`).
- **Circular Quick-Action Row (3 to 4 buttons max):** `48×48px` circular glass/tonal buttons with crisp `20px` outline icons (Lucide/SF-style) and concise 1-word labels underneath (`+ Spesa`, `+ Entrata`, `Giroconto`, `Budget`).

### B. Transaction Feed

- Grouped chronologically by day (`Oggi`, `Ieri`, `14 Nov`) with daily net subtotal on the right of the group header.
- Each row (`min-height: 56px`):
  - Left: `40×40px` squircle (`rounded-2xl`) category/merchant icon with subtle tinted background.
  - Center: Merchant/Note title (`font-medium`) + Category & Account subtitle (`text-xs opacity-60`).
  - Right: Tabular amount (`-24,50 €` in primary ink; `+1.850,00 €` in `#0D9488`) + tiny sync indicator dot only if `pending` offline.

### C. Budget Progress Cards

- Clean card showing Category Icon + Name, `Speso / Limite` in tabular figures, and an `8px` rounded-full progress track with smooth spring width transition (`transition: width 350ms cubic-bezier(0.22, 1, 0.36, 1)`).

### D. Custom Liquid Glass Dropdowns (`GlassSelect`)

- **Ban Native `<select>` & Text Chevrons:** NEVER use raw browser `<select>` elements or literal `▼` / `▾` characters inside select triggers or pills. Always use `@/components/ui/GlassSelect.vue`.
- **Trigger Anatomy:** Crisp single `ChevronDown` icon (`16px`, `shrink-0`, `pointer-events-none`, rotating smoothly `180deg` when open), balanced horizontal padding (`px-3.5 py-2.5` for input variant, `px-4 py-2` for pill variant), and fixed height (`h-10`/`h-11` inputs, `h-9` pill) with zero vertical height jump.
- **Liquid Glass Popover:** Render options inside `<Teleport to="body">` with `.liquid-glass`, `rounded-2xl`, `p-1.5`, `z-50` (and high stacking above modal backdrops), dynamically flipping upward when near the bottom viewport edge.
- **Option Rows & Accessibility:** Minimum height `40px` desktop / `44px` touch, supporting optional leading icon or color dot, truncated label, optional tabular trailing badge, and Cobalt/Teal `Check` icon on the selected item. Provide `role="combobox"` / `role="listbox"`, `ArrowUp` / `ArrowDown` / `Home` / `End` navigation, `Enter` / `Space` selection, `Esc` dismissal, and click-outside closing.

## 5. Multi-Device Adaptive Blueprint (Mac, iPad, iPhone)

### iPhone (`< 768px` — Standalone PWA & Thumb-Zone)

- **Navigation:** Floating bottom Liquid Glass pill (`bottom: calc(12px + env(safe-area-inset-bottom))`) with 4 destination tabs (`Home`, `Analisi`, `Budget`, `Conti`) + an elevated circular `+` action button.
- **Entry Modal:** Bottom sheet (`rounded-t-3xl`) with drag handle, category horizontal pill scroller, and a custom **4×3 tactile numeric keypad** (`1–9`, `,`, `0`, `⌫`) so the iOS keyboard never obscures the form.
- **Top Safe Area:** Sticky top header padded with `pt-[env(safe-area-inset-top)]`.

### iPad (`768px – 1199px` — iPadOS Split View & Touch/Trackpad)

- **Navigation:** Collapsible translucent left sidebar (`w-64`, `liquid-glass`) that automatically degrades to the iPhone floating bottom bar if the user resizes the app into a narrow iPadOS Split View (`< 768px`).
- **Grid:** 2-column responsive layout (Left column: Hero Balance + Budgets; Right column: Chronological Transaction Feed).
- **Targets:** All interactive elements must be at least `44×44px` with `>= 8px` spacing.

### Mac (`>= 1200px` — macOS Desktop PWA)

- **Navigation:** Persistent `240px` Liquid Glass sidebar with keyboard shortcut hints (`⌘K`, `N`) and quick account switcher.
- **Bento Dashboard:** 12-column grid (Hero Balance & Accounts `col-span-5`, Interactive Cashflow Chart `col-span-7`, Budgets `col-span-5`, Live Transaction Feed `col-span-7`).
- **Fast Keyboard Entry:** Pressing `N` opens a centered `440px` Liquid Glass modal (`rounded-2xl`) focusing directly on the amount input. Pressing `Enter` saves immediately; `Esc` dismisses.

```

---