// POST /api/designs/:id/report — generate the professional PDF report.
// Uses the same authoritative backend data as the UI (fresh from DB — never
// stale frontend state). Validates project/design/estimate/images first.
// Idempotent: regenerating replaces the previous report record.

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ownedDesign } from "@/lib/api-helpers";
import { Errors, errorResponse } from "@/lib/errors";
import { storage } from "@/lib/storage";
import { generateRenovationReport, type ReportData } from "@/lib/domain/report";
import { rateLimit } from "@/lib/rateLimit";
import { createLogger } from "@/lib/logger";

const log = createLogger("report");

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const design = await ownedDesign(user, id);
    if (design.status === "ARCHIVED") {
      throw Errors.badRequest("This design belongs to a previous photo. Please create a design for your current photo.");
    }

    const rl = rateLimit(`report:${user.id}`, 10, 60_000);
    if (!rl.ok) throw Errors.tooMany("Please wait a few seconds between report generations.");

    // ---- validation before generation ----
    const originalImage = await db.projectImage.findFirst({
      where: { projectId: design.projectId, kind: "ORIGINAL" },
      orderBy: { createdAt: "desc" },
    });
    if (!originalImage) throw Errors.badRequest("This project has no original photo — the report needs one.");

    const estimate = await db.estimate.findFirst({
      where: { designId: design.id },
      orderBy: { createdAt: "desc" },
      include: { items: true },
    });
    if (!estimate) {
      throw Errors.badRequest("Calculate the cost estimate before generating a report (step: Estimate).");
    }

    const assignments = await db.designRegionAssignment.findMany({
      where: { designId: design.id },
      include: { region: true, material: true },
    });
    if (assignments.length === 0) throw Errors.badRequest("Assign materials before generating a report.");

    const hasMismatchedRegions = assignments.some((a) => a.region.imageId && a.region.imageId !== originalImage.id);
    if (hasMismatchedRegions) {
      throw Errors.badRequest("This design was created for a previous photo and cannot be included in a report for the new photo.");
    }

    // latest generated image for this design
    const generated = await db.projectImage.findFirst({
      where: { projectId: design.projectId, kind: "GENERATED", designId: design.id },
      orderBy: { createdAt: "desc" },
    });

    const project = await db.project.findUnique({ where: { id: design.projectId } });
    if (!project) throw Errors.notFound("Project");

    // measurements recomputed server-side for consistency
    const { computeMeasurements } = await import("@/lib/domain/measurement");
    const { polygonArea } = await import("@/lib/geometry");
    const regions = await db.detectedRegion.findMany({ where: { projectId: design.projectId } });
    const profile = await db.measurementProfile.findFirst({ where: { projectId: design.projectId } });
    const measurements = computeMeasurements({
      regions: regions.map((r) => ({
        id: r.id,
        type: r.type,
        label: r.label,
        polygon: JSON.parse(r.polygon) as Array<{ x: number; y: number }>,
        areaRatio: polygonArea(JSON.parse(r.polygon) as Array<{ x: number; y: number }>),
        accepted: r.accepted,
      })),
      imageWidth: originalImage.width ?? 1024,
      imageHeight: originalImage.height ?? 1024,
      reference: profile
        ? { referenceType: profile.referenceType, refRegionId: profile.refRegionId, refWidthFt: profile.refWidthFt, refHeightFt: profile.refHeightFt }
        : null,
    });

    let originalBuf: Buffer;
    try {
      originalBuf = await storage.get(originalImage.storageKey);
    } catch (err) {
      log.error("Failed to load original image for report", { err });
      throw Errors.badRequest("Could not retrieve original image from storage. Please re-upload your photo.");
    }

    let redesignBuf: Buffer | null = null;
    if (generated) {
      try {
        redesignBuf = await storage.get(generated.storageKey);
      } catch (err) {
        log.warn("Could not load generated redesign image for report; proceeding with original only", { err });
        redesignBuf = null;
      }
    }

    const reportData: ReportData = {
      projectName: project.name,
      projectDescription: project.description,
      designName: design.name,
      clientName: user.name ?? user.email,
      clientEmail: user.email,
      generatedAt: new Date(),
      originalImage: originalBuf,
      redesignImage: redesignBuf,
      assignments: assignments.map((a) => ({
        regionLabel: a.region.label,
        regionType: a.region.type,
        materialName: a.material.name,
        materialCategory: a.material.category,
        colorName: a.colorName,
        finish: a.finishChoice,
      })),
      measurements: {
        confidence: measurements.confidence,
        assumptions: measurements.assumptions,
        referenceUsed: measurements.referenceUsed,
        regions: measurements.regions.map((r) => ({
          label: r.label,
          type: r.type,
          areaSqft: r.areaSqft,
          lengthFt: r.lengthFt,
          confidence: r.confidence,
        })),
        wall: measurements.wall,
      },
      estimate: {
        items: estimate.items.map((i) => ({
          regionLabel: i.regionLabel,
          regionType: i.regionType,
          materialName: i.materialName,
          surfaceArea: i.surfaceArea,
          isLinear: i.isLinear,
          baseQuantity: i.baseQuantity,
          wastagePercent: i.wastagePercent,
          wastageQuantity: i.wastageQuantity,
          finalQuantity: i.finalQuantity,
          unit: i.unit,
          materialRate: i.materialRate,
          materialCost: i.materialCost,
          laborRate: i.laborRate,
          laborCost: i.laborCost,
          subtotal: i.subtotal,
          confidence: i.confidence,
        })),
        categoryTotals: [],
        totalMaterialCost: estimate.totalMaterialCost,
        totalLaborCost: estimate.totalLaborCost,
        grandTotal: estimate.grandTotal,
        lowEstimate: estimate.lowEstimate,
        highEstimate: estimate.highEstimate,
        totalArea: estimate.totalArea,
        assumptions: JSON.parse(estimate.assumptions) as string[],
      },
    };

    // category totals recomputed from items
    const byCat = new Map<string, { materialCost: number; laborCost: number; subtotal: number }>();
    for (const it of estimate.items) {
      const cur = byCat.get(it.materialCategory) ?? { materialCost: 0, laborCost: 0, subtotal: 0 };
      cur.materialCost += it.materialCost;
      cur.laborCost += it.laborCost;
      cur.subtotal += it.subtotal;
      byCat.set(it.materialCategory, cur);
    }
    reportData.estimate.categoryTotals = Array.from(byCat.entries()).map(([category, v]) => ({ category, ...v }));

    const pdfBuffer = await generateRenovationReport(reportData);

    const safeName = project.name.replace(/[^a-zA-Z0-9 _-]/g, "").slice(0, 50) || "renovation";
    const key = `reports/${design.projectId}/${design.id}_${Date.now().toString(36)}.pdf`;
    await storage.put(key, pdfBuffer, "application/pdf");

    // replace previous reports for this design (idempotent regenerate)
    const old = await db.report.findMany({ where: { designId: design.id } });
    for (const o of old) await storage.remove(o.storageKey).catch(() => undefined);
    await db.report.deleteMany({ where: { designId: design.id } });

    const report = await db.report.create({
      data: {
        designId: design.id,
        projectId: design.projectId,
        storageKey: key,
        fileName: `${safeName} — ${design.name} (Renovation Report).pdf`,
        sizeBytes: pdfBuffer.length,
      },
    });

    await db.project.update({ where: { id: design.projectId }, data: { status: "COMPLETED" } });

    log.info("report generated", { reportId: report.id, designId: design.id, bytes: pdfBuffer.length });
    return NextResponse.json({ report: { id: report.id, fileName: report.fileName, sizeBytes: report.sizeBytes, downloadUrl: `/api/reports/${report.id}` } }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}

export const dynamic = "force-dynamic";
export const maxDuration = 120;
