// Regenerate the demo visualization with the fixed prompt (no text labels)
import { db } from "../src/lib/db";
import { storage } from "../src/lib/storage";
import { generateVisualization } from "../src/lib/ai/visualization";
import { readFile } from "fs/promises";
import sharp from "sharp";

async function main() {
  const design = await db.design.findFirst({
    where: { name: "Design A — Warm Modern" },
    include: { assignments: { include: { region: true, material: true } } },
  });
  if (!design) throw new Error("demo design not found");
  const image = await db.projectImage.findFirst({
    where: { projectId: design.projectId, kind: "ORIGINAL" },
  });
  if (!image) throw new Error("no original image");

  const buf = await storage.get(image.storageKey);
  const viz = await generateVisualization({
    originalBuffer: buf,
    mimeType: image.mimeType,
    input: {
      designName: design.name,
      assignments: design.assignments.map((a) => ({
        regionLabel: a.region.label,
        regionType: a.region.type,
        materialName: a.material.name,
        materialCategory: a.material.category,
        colorName: a.colorName,
        finish: a.finishChoice,
      })),
    },
    width: image.width ?? 1672,
    height: image.height ?? 941,
  });

  // replace the existing v1 generated image
  const existing = await db.projectImage.findFirst({
    where: { projectId: design.projectId, kind: "GENERATED" },
  });
  if (existing) {
    await storage.remove(existing.storageKey).catch(() => undefined);
    const meta = await sharp(viz.imageBuffer).metadata();
    await db.projectImage.update({
      where: { id: existing.id },
      data: {
        storageKey: `projects/${design.projectId}/design_${design.id}_v1_regen.png`,
        width: meta.width ?? null,
        height: meta.height ?? null,
        sizeBytes: viz.imageBuffer.length,
      },
    });
    await storage.put(`projects/${design.projectId}/design_${design.id}_v1_regen.png`, viz.imageBuffer, "image/png");
  }
  console.log("regenerated:", viz.imageBuffer.length, "bytes");
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
