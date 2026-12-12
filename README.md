<div align="center">

# CREOVA — Creative Design Studio

**Create beyond imagination.**

An offline-first, local-first creative design, vector illustration, presentation, and brand studio crafted with **Light & Colorful Neumorphism**, **Glassmorphic motion polish**, **multi-touch tablet navigation**, and **IndexedDB persistence**.

<p>
  <img src="https://img.shields.io/badge/Creator-Mahedi%20Hasan%20Fahim-8174D9?style=for-the-badge" alt="Creator: Mahedi Hasan Fahim" />
  <img src="https://img.shields.io/badge/Nationality-Bangladeshi%20%F0%9F%87%A7%F0%9F%87%A9-006A4E?style=for-the-badge" alt="Nationality: Bangladeshi" />
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=000" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-Strict-3178C6?style=for-the-badge&logo=typescript&logoColor=fff" alt="TypeScript" />
  <img src="https://img.shields.io/badge/PWA-Offline%20Ready-5A0FC8?style=for-the-badge" alt="PWA Offline Ready" />
</p>

</div>

---

## Author & Full Credit

> ### Created & Architected by **Mahedi Hasan Fahim**
> **Nationality:** **Bangladeshi** 🇧🇩
>
> **CREOVA** is envisioned, designed, and engineered with pride by **Mahedi Hasan Fahim** from **Bangladesh**.
> Every workspace, visual interaction, neumorphic & glassmorphic aesthetic, vector/canvas workflow, and tablet-friendly touch experience in this studio carries full authorship and credit to **Mahedi Hasan Fahim**.

| Role | Name | Nationality |
| :--- | :--- | :--- |
| **Creator, Designer & Lead Developer** | **Mahedi Hasan Fahim** | **Bangladeshi** 🇧🇩 |

---

## Key Features & Workspaces

CREOVA brings **11 integrated creative workspaces** plus an interactive **Studio Guide & Shortcuts** system together into one unified, offline-capable studio:

| Workspace | What It Does |
| :--- | :--- |
| **Dashboard** | Quick-start launchpad for new canvases, templates, presentations, recent documents, and local storage status. |
| **Design Canvas** | Infinite multi-artboard vector & layout editor powered by **Fabric.js 7** with Pen (`P`), Curvature (`Shift+C`), Direct Node Editing (`A`), Shape Builder (`Shift+M`), Pathfinder booleans, universal & per-corner radius handles, continuous shape multi-draw, layers, snapping, minimap, right-click context actions, and SVG/PNG/PDF export. |
| **Templates & Bulk** | Ready-to-customize social, banner, and print templates with inline editing and CSV/batch bulk campaign generation. |
| **Brand Kit & Tokens** | Centralized palette swatches, brand typography roles, logo assets, and exportable CSS/JSON design tokens. |
| **Presentation Studio** | Full-stage slide editor with infinite zoom & pan, drag-to-draw shapes/text, interactive charts & tables, smart snapping, ruler guides, speaker notes, fullscreen **Present** mode, and PPTX / PDF / HTML / JSON export. |
| **Color Lab** | Color harmony generator (complementary, analogous, triadic, split-complementary, monochromatic), image color extraction, color blindness simulation, and live WCAG AA/AAA contrast checking. |
| **Gradient Studio** | Interactive multi-stop Linear, Radial, and Conic gradient builder with live CSS output and presets. |
| **Typography Lab** | Font pairing workbench with modular scale preview, bundled local fonts, Google Font / custom font loading, and CSS export. |
| **Mockup Studio** | Device frame showcase studio (Smartphone, Tablet, Laptop, Browser, Social) with adjustable backdrop, shadow, zoom/pan viewport, and crisp 1600×1000 PNG export. |
| **Project Library** | Local IndexedDB project manager with search, duplication, soft-delete/restore, and full JSON backup/restore. |
| **Settings** | Theme switcher (**Light** & **Colorful** Neumorphism), custom accent picker, canvas grid/snapping defaults, reduced-motion toggle, and storage controls. |

---

## Highlights

- **Glassmorphic Preloading Experience**: Smooth emblem stroke reveal followed by a slow, feathered top-left to bottom-right frosted-glass reflection across the preloader card (`prefers-reduced-motion` aware).
- **Tablet & Touch-First Navigation**:
  - Native non-passive two-finger **pinch-to-zoom** and **two-finger pan** across **Design Canvas**, **Presentation Studio**, and **Mockup Studio** — automatically pausing active drawing, marquee, or transform operations while fingers are down.
  - Slide-over navigation, overlay inspector drawers, and touch-friendly quick actions on portrait and landscape tablet viewports.
- **Precision Vector & Corner Geometry**:
  - World-space invariant **Direct Node Editing** (`A`) for anchors, Bézier handles, and path segment insertion without coordinate drift.
  - Per-corner & multi-corner radius controls with Round, Chamfer, Squircle, and Scoop profiles plus live on-canvas corner handles.
- **Local-First & Offline PWA**:
  - Persistent storage via **IndexedDB (Dexie)** with full JSON backup export/import and **Workbox / Vite PWA** offline caching.

---

## Tech Stack

- **Frontend Framework**: React 19, TypeScript, Vite 8
- **Styling & Motion**: Tailwind CSS v4, Motion (`motion/react`), Lucide Icons, self-hosted `@fontsource` typography (`Outfit`, `Plus Jakarta Sans`, `DM Sans`, `Playfair Display`, `Fraunces`, `JetBrains Mono`)
- **Canvas & Graphics**: Fabric.js v7, custom Spatial Index, Boolean/Pathfinder, SVG Interop, and Multi-Touch Gesture Engine
- **State & Storage**: Zustand v5, Dexie (IndexedDB), DOMPurify
- **Export Engines**: `pptxgenjs` (PPTX), `jspdf` (PDF), `jszip` (ZIP bundles), Canvas PNG/SVG exporters
- **Testing & Quality**: Vitest (`fake-indexeddb`) + Playwright End-to-End Browser Suite

---

## Getting Started

### Prerequisites

- **Node.js** `18+` (recommended `20+`)
- **npm** (or `bun`)

### Installation

```bash
git clone <your-repository-url>
cd creova
npm install
```

### Run Development Server

```bash
npm run dev
```

The app runs on `http://localhost:3000`.

### Build for Production

```bash
npm run build
npm run preview
```

---

## Testing & Verification

```bash
# Type-check with TypeScript
npm run lint

# Run unit tests (Vitest)
npm test

# Run full browser E2E suite (Playwright)
npx playwright test
```

---

## Keyboard Shortcuts Quick Reference

Press **`Ctrl / Cmd + K`** anywhere for the Command Palette, or open **Help & Shortcuts** below Settings in the sidebar.

| Shortcut | Action |
| :--- | :--- |
| `V` / `H` / `A` / `P` | Select / Hand Pan / Direct Node Edit / Bézier Pen |
| `R` / `O` / `T` / `L` | Rectangle / Circle / Text / Line tools |
| `Shift + M` / `Shift + C` | Shape Builder / Curvature Tool |
| `Space + Drag` | Pan viewport smoothly |
| `Ctrl / Cmd + Wheel` | Zoom toward cursor |
| `Ctrl / Cmd + 0` / `1` | Fit active artboard/slide / Fit all artboards |
| `Ctrl / Cmd + D` / `G` | Duplicate / Group selection |
| `Ctrl / Cmd + Z` / `Shift + Z` | Undo / Redo |
| `Ctrl / Cmd + S` | Save locally to IndexedDB |

---

## Project Structure

```text
├── e2e/                     # Playwright end-to-end tests
├── public/                  # Static & PWA assets
├── src/
│   ├── components/          # Reusable UI, canvas overlays, preloader, modals, layout
│   ├── db/                  # Dexie IndexedDB schema & project persistence
│   ├── hooks/               # Viewport touch gesture hooks
│   ├── presentation/        # Presentation Studio stage, charts, tables, exporters
│   ├── store/               # Zustand global app store
│   ├── tests/               # Vitest unit & engine test suites
│   ├── types/               # TypeScript domain models
│   ├── utils/               # Vector/node math, corner engine, color, gradient, touch engines
│   └── workspaces/          # All 11 CREOVA studio workspaces
├── index.html
├── package.json
└── vite.config.ts
```

---

<div align="center">

### Proudly Made in Bangladesh 🇧🇩
**Designed & Developed by [Mahedi Hasan Fahim](#author--full-credit)** — *Bangladeshi Software & Creative Tools Developer*

</div>
