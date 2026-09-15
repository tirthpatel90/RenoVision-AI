// EstimatePipeline — orchestrates measurements → quantities → costs → persistence.
// Shared by the API route and the seed script (single source of truth).

import { db } from "../db";
import { Errors } from "../errors";
import { computeMeasurements } from "./measurement";
import { calculateQuantity, QuantityValidationError } from "./quantity";
import { calculateCost, type CostInputItem } from "./cost";
import { polygonArea } from "../geometry";
import type { Polygon } from "../geometry";

export async function calculateAndPersistEstimate(designId: string) {
  const design = await db.design.findUnique({
    where: { id: designId },
    include: { project: true },
  });
  if (!design) throw Errors.notFound("Design");
  if (design.status === "ARCHIVED") {
    throw Errors.badRequest("This design belongs to a previous photo. Please create a design for your new photo.");
  }

  const [image, regions, assignments, profile] = await Promise.all([
    db.projectImage.findFirst({ where: { projectId: design.projectId, kind: "ORIGINAL" }, orderBy: { createdAt: "desc" } }),
    db.detectedRegion.findMany({ where: { projectId: design.projectId } }),
    db.designRegionAssignment.findMany({ where: { designId: design.id }, include: { region: true, material: true } }),
    db.measurementProfile.findFirst({ where: { projectId: design.projectId }, orderBy: { updatedAt: "desc" } }),
  ]);

  if (!image) throw Errors.badRequest("Upload a photo first.");
  if (assignments.length === 0) {
    throw Errors.badRequest("Assign materials to at least one region before calculating an estimate.");
  }

  // Ensure assigned regions belong to the active image
  const hasMismatchedRegions = assignments.some((a) => a.region.imageId && a.region.imageId !== image.id);
  if (hasMismatchedRegions) {
    throw Errors.badRequest("This design was created for a previous photo and cannot be calculated against the new photo.");
  }

  const measurements = computeMeasurements({
    regions: regions.map((r) => ({
      id: r.id,
      type: r.type,
      label: r.label,
      polygon: JSON.parse(r.polygon) as Polygon,
      areaRatio: polygonArea(JSON.parse(r.polygon) as Polygon),
      accepted: r.accepted,
    })),
    imageWidth: image.width ?? 1024,
    imageHeight: image.height ?? 1024,
    reference: profile
      ? { referenceType: profile.referenceType, refRegionId: profile.refRegionId, refWidthFt: profile.refWidthFt, refHeightFt: profile.refHeightFt }
      : null,
  });

  const measurementByRegion = new Map(measurements.regions.map((r) => [r.regionId, r]));

  interface ItemRow {
    cost: CostInputItem;
    baseQuantity: number;
    wastageQuantity: number;
  }
  const rows: ItemRow[] = [];
  for (const a of assignments) {
    const m = measurementByRegion.get(a.regionId);
    if (!m) continue;
    const mat = a.material;
    const wastagePercent = a.customWastagePercent ?? mat.wastagePercent;
    const materialRate = a.customMaterialRate ?? mat.materialRate;
    const laborRate = a.customLaborRate ?? mat.laborRate;

    const qty = calculateQuantity({
      surfaceAreaSqft: m.areaSqft,
      lengthFt: m.lengthFt,
      category: mat.category,
      coverage: mat.coverage,
      wastagePercent,
    });

    rows.push({
      baseQuantity: qty.baseQuantity,
      wastageQuantity: qty.wastageQuantity,
      cost: {
        regionId: a.regionId,
        regionLabel: a.region.label,
        regionType: a.region.type,
        materialId: mat.id,
        materialName: mat.name,
        materialCategory: mat.category,
        surfaceAreaSqft: m.areaSqft,
        lengthFt: m.lengthFt,
        isLinear: qty.isLinear,
        finalQuantity: qty.finalQuantity,
        unit: qty.unit,
        materialRate,
        laborRate,
        laborBasis: (mat.laborBasis as "per_unit" | "per_sqft" | "per_rft") ?? "per_unit",
        wastagePercent,
        confidence: m.confidence,
      },
    });
  }

  if (rows.length === 0) {
    throw Errors.badRequest("None of the assigned regions could be measured. Check your region edits and try again.");
  }

  const cost = calculateCost(rows.map((r) => r.cost));

  const estimate = await db.$transaction(async (tx) => {
    await tx.estimate.deleteMany({ where: { designId: design.id } });
    const est = await tx.estimate.create({
      data: {
        designId: design.id,
        totalMaterialCost: cost.totalMaterialCost,
        totalLaborCost: cost.totalLaborCost,
        grandTotal: cost.grandTotal,
        lowEstimate: cost.lowEstimate,
        highEstimate: cost.highEstimate,
        totalArea: cost.totalArea,
        assumptions: JSON.stringify([...measurements.assumptions, ...cost.assumptions]),
        items: {
          create: rows.map((r) => {
            const ci = cost.items.find((c) => c.regionId === r.cost.regionId);
            return {
              regionId: r.cost.regionId,
              materialId: r.cost.materialId,
              regionLabel: r.cost.regionLabel,
              regionType: r.cost.regionType,
              materialName: r.cost.materialName,
              materialCategory: r.cost.materialCategory,
              surfaceArea: r.cost.surfaceAreaSqft,
              isLinear: r.cost.isLinear,
              baseQuantity: r.baseQuantity,
              wastagePercent: r.cost.wastagePercent,
              wastageQuantity: r.wastageQuantity,
              finalQuantity: r.cost.finalQuantity,
              unit: r.cost.unit,
              materialRate: r.cost.materialRate,
              materialCost: ci?.materialCost ?? 0,
              laborRate: r.cost.laborRate,
              laborCost: ci?.laborCost ?? 0,
              subtotal: ci?.subtotal ?? 0,
              confidence: r.cost.confidence,
            };
          }),
        },
      },
      include: { items: true },
    });
    await tx.design.update({ where: { id: design.id }, data: { status: "ESTIMATED" } });
    await tx.project.update({ where: { id: design.projectId }, data: { status: "ESTIMATED" } });
    return est;
  });

  return {
    estimate,
    measurements: {
      confidence: measurements.confidence,
      assumptions: measurements.assumptions,
      referenceUsed: measurements.referenceUsed,
      wall: measurements.wall,
      totals: measurements.totals,
      regions: measurements.regions,
    },
  };
}

export { QuantityValidationError };
