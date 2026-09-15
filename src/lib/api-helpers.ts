// API helpers: ownership enforcement (server-side authorization on EVERY
// project-scoped request), DTO serialization, and request parsing.

import { db } from "./db";
import { Errors } from "./errors";
import type { AuthUser } from "./auth";

export async function ownedProject(user: AuthUser, projectId: string) {
  const project = await db.project.findFirst({
    where: { id: projectId, userId: user.id, deletedAt: null },
  });
  if (!project) throw Errors.notFound("Project");
  return project;
}

export async function ownedDesign(user: AuthUser, designId: string) {
  const design = await db.design.findFirst({
    where: { id: designId, project: { userId: user.id, deletedAt: null } },
    include: { project: true },
  });
  if (!design) throw Errors.notFound("Design");
  return design;
}

export async function ownedReport(user: AuthUser, reportId: string) {
  const report = await db.report.findFirst({
    where: { id: reportId, project: { userId: user.id, deletedAt: null } },
    include: { design: true, project: true },
  });
  if (!report) throw Errors.notFound("Report");
  return report;
}

export async function readJson<T>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw Errors.badRequest("Invalid JSON body.");
  }
}

// ---------- DTO serializers ----------

export function parseJsonField<T>(value: string | null, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export function serializeRegion(region: {
  id: string;
  projectId: string;
  type: string;
  label: string;
  polygon: string;
  confidence: number;
  areaRatio: number;
  accepted: boolean;
  source: string;
  sortOrder: number;
}) {
  return {
    id: region.id,
    projectId: region.projectId,
    type: region.type,
    label: region.label,
    polygon: parseJsonField<Array<{ x: number; y: number }>>(region.polygon, []),
    confidence: region.confidence,
    areaRatio: region.areaRatio,
    accepted: region.accepted,
    source: region.source,
    sortOrder: region.sortOrder,
  };
}

export function serializeMaterial(m: {
  id: string;
  slug: string;
  name: string;
  category: string;
  description: string;
  finish: string;
  unit: string;
  coverage: number | null;
  coverageNote: string | null;
  wastagePercent: number;
  materialRate: number;
  laborRate: number;
  laborBasis: string;
  durabilityRating: number;
  maintenanceRating: number;
  suitableSurfaces: string;
  colorOptions: string;
  advantages: string;
  limitations: string;
  recommendedUsage: string;
  swatchColors: string;
}) {
  return {
    id: m.id,
    slug: m.slug,
    name: m.name,
    category: m.category,
    description: m.description,
    finish: m.finish,
    unit: m.unit,
    coverage: m.coverage,
    coverageNote: m.coverageNote,
    wastagePercent: m.wastagePercent,
    materialRate: m.materialRate,
    laborRate: m.laborRate,
    laborBasis: m.laborBasis,
    durabilityRating: m.durabilityRating,
    maintenanceRating: m.maintenanceRating,
    suitableSurfaces: parseJsonField<string[]>(m.suitableSurfaces, []),
    colorOptions: parseJsonField<Array<{ name: string; hex: string }>>(m.colorOptions, []),
    advantages: parseJsonField<string[]>(m.advantages, []),
    limitations: parseJsonField<string[]>(m.limitations, []),
    recommendedUsage: m.recommendedUsage,
    swatchColors: parseJsonField<string[]>(m.swatchColors, []),
  };
}

export function serializeDesign(
  d: {
    id: string;
    projectId: string;
    name: string;
    description: string | null;
    styleTag: string | null;
    status: string;
    isPreferred: boolean;
    version: number;
    promptText: string | null;
    createdAt: Date;
    updatedAt: Date;
  },
  extras?: Record<string, unknown>
) {
  return {
    id: d.id,
    projectId: d.projectId,
    name: d.name,
    description: d.description,
    styleTag: d.styleTag,
    status: d.status,
    isPreferred: d.isPreferred,
    version: d.version,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
    ...(extras ?? {}),
  };
}

export function serializeEstimate(e: {
  id: string;
  designId: string;
  totalMaterialCost: number;
  totalLaborCost: number;
  grandTotal: number;
  lowEstimate: number;
  highEstimate: number;
  totalArea: number;
  assumptions: string;
  createdAt: Date;
  items: Array<{
    id: string;
    regionId: string;
    materialId: string;
    regionLabel: string;
    regionType: string;
    materialName: string;
    materialCategory: string;
    surfaceArea: number;
    isLinear: boolean;
    baseQuantity: number;
    wastagePercent: number;
    wastageQuantity: number;
    finalQuantity: number;
    unit: string;
    materialRate: number;
    materialCost: number;
    laborRate: number;
    laborCost: number;
    subtotal: number;
    confidence: string;
    notes: string | null;
  }>;
}) {
  return {
    id: e.id,
    designId: e.designId,
    totalMaterialCost: e.totalMaterialCost,
    totalLaborCost: e.totalLaborCost,
    grandTotal: e.grandTotal,
    lowEstimate: e.lowEstimate,
    highEstimate: e.highEstimate,
    totalArea: e.totalArea,
    assumptions: parseJsonField<string[]>(e.assumptions, []),
    createdAt: e.createdAt,
    items: e.items.map((i) => ({ ...i })),
  };
}

export function serializeImage(img: {
  id: string;
  projectId: string;
  kind: string;
  mimeType: string;
  width: number | null;
  height: number | null;
  sizeBytes: number;
  designId: string | null;
  versionLabel: string | null;
  createdAt: Date;
}) {
  return {
    id: img.id,
    projectId: img.projectId,
    kind: img.kind,
    url: `/api/files/${img.id}`,
    mimeType: img.mimeType,
    width: img.width,
    height: img.height,
    sizeBytes: img.sizeBytes,
    designId: img.designId,
    versionLabel: img.versionLabel,
    createdAt: img.createdAt,
  };
}
