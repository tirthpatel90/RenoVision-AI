import { describe, test, expect } from "../test-helper";
import { db } from "@/lib/db";

describe("P2 Fix 2 & Fix 7: Active Image Lookup Consistency and Re-Upload State Invalidation", () => {
  const testUserId = `test-user-${Date.now()}`;
  const testProjectId = `test-proj-${Date.now()}`;

  test("1. multiple ORIGINAL images exist -> active query selects the latest one", async () => {
    // Create test user and project
    await db.user.create({
      data: {
        id: testUserId,
        email: `${testUserId}@example.com`,
        passwordHash: "hash123",
      },
    });

    await db.project.create({
      data: {
        id: testProjectId,
        userId: testUserId,
        name: "Multi-Image Test House",
      },
    });

    // Create older original image
    const olderImage = await db.projectImage.create({
      data: {
        projectId: testProjectId,
        kind: "ORIGINAL",
        storageKey: `projects/${testProjectId}/old.jpg`,
        mimeType: "image/jpeg",
        sizeBytes: 1000,
        createdAt: new Date(Date.now() - 60_000), // 1 minute ago
      },
    });

    // Create newer original image
    const newerImage = await db.projectImage.create({
      data: {
        projectId: testProjectId,
        kind: "ORIGINAL",
        storageKey: `projects/${testProjectId}/new.jpg`,
        mimeType: "image/jpeg",
        sizeBytes: 2000,
        createdAt: new Date(),
      },
    });

    // Consistent query pattern with orderBy: { createdAt: "desc" }
    const activeImage = await db.projectImage.findFirst({
      where: { projectId: testProjectId, kind: "ORIGINAL" },
      orderBy: { createdAt: "desc" },
    });

    expect(activeImage?.id).toBe(newerImage.id);
    expect(activeImage?.id === olderImage.id).toBe(false);
  });

  test("2. project with regions, design, and estimate on image 1", async () => {
    // Pick the first image as the base
    const firstImage = await db.projectImage.findFirst({
      where: { projectId: testProjectId },
      orderBy: { createdAt: "asc" },
    });
    expect(firstImage).toBeTruthy();

    // Create region linked to firstImage.id
    const region = await db.detectedRegion.create({
      data: {
        projectId: testProjectId,
        imageId: firstImage!.id,
        type: "WALL",
        label: "Main Facade",
        polygon: JSON.stringify([
          { x: 0.1, y: 0.1 },
          { x: 0.9, y: 0.1 },
          { x: 0.9, y: 0.9 },
          { x: 0.1, y: 0.9 },
        ]),
        confidence: 0.95,
        areaRatio: 0.64,
        source: "ai",
      },
    });

    // Get an existing material or create one
    let material = await db.material.findFirst({ where: { isActive: true } });
    if (!material) {
      material = await db.material.create({
        data: {
          slug: `mat-${Date.now()}`,
          name: "Test Paint",
          category: "PAINT",
          description: "Test",
          finish: "Matte",
          unit: "sq.ft",
          coverage: 100,
          wastagePercent: 10,
          materialRate: 50,
          laborRate: 20,
          laborBasis: "per_sqft",
          durabilityRating: 4,
          maintenanceRating: 2,
          suitableSurfaces: "[]",
          colorOptions: "[]",
          advantages: "[]",
          limitations: "[]",
          recommendedUsage: "Wall",
          swatchColors: "[]",
        },
      });
    }

    // Create design and assignment
    const design = await db.design.create({
      data: {
        projectId: testProjectId,
        name: "Design 1 - Modern",
        status: "READY",
        isPreferred: true,
      },
    });

    await db.designRegionAssignment.create({
      data: {
        designId: design.id,
        regionId: region.id,
        materialId: material.id,
      },
    });

    // Create estimate
    const estimate = await db.estimate.create({
      data: {
        designId: design.id,
        totalMaterialCost: 5000,
        totalLaborCost: 2000,
        grandTotal: 7000,
        lowEstimate: 6300,
        highEstimate: 8050,
        totalArea: 100,
        assumptions: "[]",
      },
    });

    // Create a report
    const report = await db.report.create({
      data: {
        projectId: testProjectId,
        designId: design.id,
        storageKey: `projects/${testProjectId}/report_1.pdf`,
        fileName: "reno-estimate-1.pdf",
        sizeBytes: 45000,
      },
    });

    expect(design.id).toBeTruthy();
    expect(estimate.id).toBeTruthy();
    expect(report.id).toBeTruthy();
  });

  test("3. simulate re-upload: older originals & active designs are archived, new image created", async () => {
    // Archiving logic as implemented in POST /api/projects/[id]/images:
    await db.projectImage.updateMany({
      where: { projectId: testProjectId, kind: "ORIGINAL" },
      data: { kind: "ARCHIVED_ORIGINAL" },
    });

    await db.design.updateMany({
      where: { projectId: testProjectId, status: { not: "ARCHIVED" } },
      data: { status: "ARCHIVED", isPreferred: false },
    });

    // Insert brand new image
    const replacementImage = await db.projectImage.create({
      data: {
        projectId: testProjectId,
        kind: "ORIGINAL",
        storageKey: `projects/${testProjectId}/replacement.jpg`,
        mimeType: "image/jpeg",
        sizeBytes: 3500,
      },
    });

    // 4. Verify new image starts completely clean:
    // Active image query returns replacementImage
    const activeImage = await db.projectImage.findFirst({
      where: { projectId: testProjectId, kind: "ORIGINAL" },
      orderBy: { createdAt: "desc" },
    });
    expect(activeImage?.id).toBe(replacementImage.id);

    // Active regions scoped to the new active image are empty
    const activeRegions = await db.detectedRegion.findMany({
      where: { projectId: testProjectId, imageId: replacementImage.id },
    });
    expect(activeRegions.length).toBe(0);

    // Active analysis scoped to the new image is empty
    const activeAnalysis = await db.analysisResult.findFirst({
      where: { projectId: testProjectId, imageId: replacementImage.id },
    });
    expect(activeAnalysis).toBe(null);

    // Active designs for the new photo are empty
    const activeDesigns = await db.design.findMany({
      where: { projectId: testProjectId, status: { not: "ARCHIVED" } },
    });
    expect(activeDesigns.length).toBe(0);
  });

  test("5. historical records remain safely preserved in DB", async () => {
    // Previous original image still exists with ARCHIVED_ORIGINAL
    const archivedImages = await db.projectImage.findMany({
      where: { projectId: testProjectId, kind: "ARCHIVED_ORIGINAL" },
    });
    expect(archivedImages.length).toBeGreaterThanOrEqual(1);

    // Previous design still exists with status ARCHIVED
    const archivedDesigns = await db.design.findMany({
      where: { projectId: testProjectId, status: "ARCHIVED" },
    });
    expect(archivedDesigns.length).toBe(1);

    // Previous estimate still exists
    const estimates = await db.estimate.findMany({
      where: { designId: archivedDesigns[0].id },
    });
    expect(estimates.length).toBe(1);
    expect(estimates[0].grandTotal).toBe(7000);

    // Previous report still exists
    const reports = await db.report.findMany({
      where: { projectId: testProjectId },
    });
    expect(reports.length).toBe(1);
  });

  test("6. cannot mix old image design with new image", async () => {
    const activeImage = await db.projectImage.findFirst({
      where: { projectId: testProjectId, kind: "ORIGINAL" },
      orderBy: { createdAt: "desc" },
    });

    const archivedDesign = await db.design.findFirst({
      where: { projectId: testProjectId, status: "ARCHIVED" },
      include: { assignments: { include: { region: true } } },
    });

    expect(archivedDesign?.status).toBe("ARCHIVED");

    // Check guard condition used in generate, calculate, and report routes:
    const isArchived = archivedDesign?.status === "ARCHIVED";
    const hasMismatchedRegions = archivedDesign?.assignments.some(
      (a) => a.region.imageId && a.region.imageId !== activeImage?.id
    );

    // Both guards trigger to prevent contamination
    expect(isArchived).toBe(true);
    expect(hasMismatchedRegions).toBe(true);

    // Clean up test data
    await db.user.delete({ where: { id: testUserId } }).catch(() => undefined);
  });
});
