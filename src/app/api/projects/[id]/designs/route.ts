// Design concepts API.
//   GET  /api/projects/:id/designs
//   POST /api/projects/:id/designs — create a new design concept (A/B/C…)

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ownedProject, serializeDesign, serializeRegion } from "@/lib/api-helpers";
import { Errors, errorResponse } from "@/lib/errors";

const createSchema = z.object({
  name: z.string().trim().min(1, "Give the design a name.").max(80),
  description: z.string().trim().max(1000).optional().nullable(),
  styleTag: z.string().trim().max(40).optional().nullable(),
  copyFromDesignId: z.string().optional(), // duplicate assignments from another design
});

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const project = await ownedProject(user, id);
    const designs = await db.design.findMany({
      where: { projectId: project.id },
      orderBy: { createdAt: "asc" },
      include: {
        assignments: true,
        estimates: { orderBy: { createdAt: "desc" }, take: 1 },
      },
    });
    return NextResponse.json({
      designs: designs.map((d) =>
        serializeDesign(d, {
          assignmentCount: d.assignments.length,
          grandTotal: d.estimates[0]?.grandTotal ?? null,
        })
      ),
    });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const project = await ownedProject(user, id);

    const body = await req.json();
    const parsed = createSchema.safeParse(body);
    if (!parsed.success) throw Errors.validation("Please check the highlighted fields.", parsed.error.issues);
    const d = parsed.data;

    const count = await db.design.count({ where: { projectId: project.id } });
    if (count >= 8) throw Errors.validation("You can create up to 8 design concepts per project.");

    const design = await db.$transaction(async (tx) => {
      const nd = await tx.design.create({
        data: {
          projectId: project.id,
          name: d.name,
          description: d.description ?? null,
          styleTag: d.styleTag ?? null,
          status: "DRAFT",
          version: 1,
        },
      });
      // optionally copy assignments from an existing design
      if (d.copyFromDesignId) {
        const source = await tx.design.findFirst({
          where: { id: d.copyFromDesignId, projectId: project.id },
          include: { assignments: true },
        });
        if (source) {
          for (const a of source.assignments) {
            await tx.designRegionAssignment.create({
              data: {
                designId: nd.id,
                regionId: a.regionId,
                materialId: a.materialId,
                colorChoice: a.colorChoice,
                colorName: a.colorName,
                finishChoice: a.finishChoice,
                customMaterialRate: a.customMaterialRate,
                customLaborRate: a.customLaborRate,
                customWastagePercent: a.customWastagePercent,
              },
            });
          }
          await tx.design.update({ where: { id: nd.id }, data: { status: "READY" } });
        }
      }
      return nd;
    });

    await db.project.update({ where: { id: project.id }, data: { status: "DESIGNING" } });

    return NextResponse.json(
      {
        design: serializeDesign(design, { assignments: [] }),
        regions: (await db.detectedRegion.findMany({ where: { projectId: project.id } })).map(serializeRegion),
      },
      { status: 201 }
    );
  } catch (err) {
    return errorResponse(err);
  }
}

export const dynamic = "force-dynamic";
