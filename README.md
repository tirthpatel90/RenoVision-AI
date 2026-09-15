# RenoVision AI — Exterior House Renovation & Cost Estimation System

**See Your Home's Future Before You Renovate.**

A production-quality, end-to-end web application for pre-construction exterior
renovation planning: upload a photo of your house, let AI map the facade, assign
real materials per region, generate a structure-preserved visualization of your
**actual house**, and get transparent quantity + cost estimates with an
editable-rate calculation engine and a contractor-ready PDF report.

---

## 1. Architecture

```
┌───────────────────────────────────────────────────────────────┐
│ Next.js 16 (App Router, TypeScript) — single deployment       │
│                                                               │
│  SPA frontend (hash router)      REST API routes (/api/*)     │
│  ├─ Landing / Auth / Dashboard   ├─ auth/*   (scrypt+session) │
│  ├─ Project workspace (8 steps)  ├─ projects/* (ownership)    │
│  │   upload→analyze→regions→     ├─ designs/* (concepts)      │
│  │   design→visualize→measure→   ├─ jobs/*    (polling)       │
│  │   estimate→report             ├─ materials (catalog)       │
│  └─ Zustand + TanStack Query     ├─ files/*   (private imgs)  │
│                                 └─ reports/* (PDF download)   │
│                                                               │
│  Service layer (src/lib)                                       │
│  ├─ ai/       provider → quality / segmentation / viz          │
│  ├─ domain/   measurement / quantity / cost / report pipeline  │
│  ├─ jobs/     DB-persisted job runner (QUEUED→…→COMPLETED)     │
│  └─ storage/  StorageService abstraction (local ↔ S3-swap)     │
│                                                               │
│  Prisma ORM + SQLite (normalized, 14 entities)   sharp (images)│
│  pdf-lib + fontkit (₹-capable PDF)               @google/genai │
└───────────────────────────────────────────────────────────────┘
```

**Source-of-truth rule**: the backend calculates and persists all costs,
quantities and measurements. The frontend only renders API results; the PDF
report is generated from the same DB state (never stale frontend state).

## 2. Tech stack & justification

| Choice | Why |
|---|---|
| Next.js 16 + TypeScript | One process serves UI + API → deployment simplicity, typed end-to-end |
| Prisma + SQLite | Normalized relational integrity (FKs, indexes, transactions, soft-delete); provider-swappable to PostgreSQL |
| scrypt sessions (Node crypto) | Secure password hashing with zero extra dependencies; DB-backed httpOnly-cookie sessions |
| @google/genai (server-only) | Gemini VLM (quality + facade segmentation proposals) behind a provider abstraction |
| Deterministic Spatial Composer | Core visualization engine using sharp, polygon raster masks, and luminance preservation |
| sharp | Deterministic, fast image validation/stats/resize and pixel-accurate masking — used where AI is unnecessary |
| In-process job runner + polling | Non-blocking AI generation without extra infrastructure; DB-persisted job states are portable to a real queue later |
| Integer-paise arithmetic | Consistent financial totals (no float drift) |
| pdf-lib + DejaVu fonts | Server-side PDF with full ₹ glyph support |
| Tailwind 4 + shadcn/ui | Accessible, consistent components; custom warm architectural palette (no blue/indigo) |
| Zustand + TanStack Query | Client session/routing state + server-state caching |

## 3. AI pipeline

```
Original image
  → ImageQualityService   (sharp: resolution/brightness/contrast/focus
                           + VLM: building present? exterior? obstruction? perspective)
  → SegmentationService   (VLM → JSON bboxes → validated editable polygons;
                           heuristic fallback keeps the app usable on AI failure)
  → Material mapping      (user assignments: region → material + color)
  → VisualizationService  (image-edit model conditioned on the ORIGINAL photo;
                           strict structure-preservation prompt, no-text guard)
  → Structure-preserved redesign
```

Every AI capability has a graceful fallback: detection failure → manual region
editing; visualization failure → retry with design state preserved; low
confidence → user confirmation. The app never fabricates AI success.

## 4. Database schema (14 entities)

`User`, `Session`, `Project` (soft-delete, status state machine),
`ProjectImage` (ORIGINAL/PROCESSED/GENERATED + storage keys),
`AnalysisResult`, `DetectedRegion` (polygon JSON, confidence, accepted),
`Material` (structured catalog: coverage, wastage, rates, ratings, colors),
`Design`, `DesignVersion` (snapshots, restorable), `DesignRegionAssignment`
(region↔material + custom rate overrides), `MeasurementProfile` (reference
scale), `Estimate`, `EstimateItem`, `Report`, `Job`.

## 5. API surface

```
POST /api/auth/register|login|logout|demo    GET /api/auth/me
GET/POST /api/projects                       GET/PATCH/DELETE /api/projects/:id
POST /api/projects/:id/duplicate             POST /api/projects/:id/images
POST/GET /api/projects/:id/analyze           POST /api/projects/:id/detect
GET/POST/PUT /api/projects/:id/regions       POST /api/projects/:id/regions/reset
PATCH/DELETE /api/regions/:id                GET /api/materials, /api/materials/:id
GET/POST /api/projects/:id/designs           PATCH/DELETE /api/designs/:id
PUT /api/designs/:id/assignments             POST /api/designs/:id/generate
GET /api/jobs/:id                            GET/PUT /api/designs/:id/measurements
POST /api/designs/:id/calculate              GET /api/designs/:id/estimate
GET/POST /api/designs/:id/versions           POST /api/designs/:id/versions/:v/restore
POST /api/designs/:id/report                 GET /api/reports/:id
GET /api/files/:imageId (ownership-checked)
```

All project-scoped routes enforce server-side ownership. Validation via zod +
server-side re-validation. Rate limits on auth/AI endpoints. Structured,
sanitized error responses (no stack traces, no storage paths).

## 6. Measurement & cost methodology

**Measurements** (clearly labeled *Estimated*): region polygons (normalized
image space) × scale. Scale from (a) user-supplied reference dimensions → HIGH
confidence, (b) auto-detected door @ 3.5×7 ft → MODERATE, (c) assumed 30 ft
facade → LOW. Wall net = gross − overlapping openings (sampled polygon
overlap). Single-scale perspective limitation is stated in the UI/report.

**Quantities**: paint `area ÷ coverage(L, 2-coat)`, tiles/stone `area ÷ box
coverage`, texture `area ÷ kg coverage`, panels `area ÷ piece`, railings
`run length (r.ft)`. Wastage is explicit and material-specific.

**Costs**: `qty × material rate` + labor (`per_sqft` area × rate |
`per_rft` length × rate | `per_unit` qty × rate). Category totals → grand
total. Range = −10% / +15% (configurable). All rates/wastage editable per
region → instant backend recalculation with old→new diff.

## 7. Setup

```bash
bun install
bun run db:push        # create schema
bun prisma/seed.ts     # material catalog + shared demo project (real AI pipeline)
bun run dev            # http://localhost:3000
```

**Demo account** (seeded): `demo@renovateai.app` / `demo1234` — or click
"Explore Demo" on the landing page. The demo project "Modern Villa Renovation"
contains a real photo, AI-mapped regions, material assignments, a generated
visualization and a calculated estimate.

## 8. Testing

```bash
bun test tests/unit/engines.test.ts        # 32 unit tests: geometry, money, units,
                                           # measurement, quantity, cost, state machine
bun test tests/integration/api.test.ts     # 22 integration tests (dev server running):
                                           # auth, ownership isolation, upload validation,
                                           # region persistence, catalog, estimate
                                           # determinism, PDF report pipeline
```

## 9. Deployment notes

- **Storage**: swap `LocalStorageService` for an S3 adapter implementing the
  same `StorageService` interface (`STORAGE_PROVIDER=s3`).
- **Database**: switch Prisma provider to PostgreSQL for concurrent multi-user
  production load.
- **Jobs**: the job runner is in-process (fine for a single node). For
  serverless/HA, move `runJob` behind BullMQ/SQS — the DB state machine already
  models QUEUED/PROCESSING/COMPLETED/FAILED.
- **Secrets**: see `.env.example`; never commit real keys.

## 10. Limitations & disclaimer

Visual measurements are approximate (perspective, occlusion, unknown
dimensions). Cost estimates are advisory and must be verified with local
suppliers and contractors. The platform does **not** provide interior design,
structural engineering, safety certification, or legally binding estimates.
