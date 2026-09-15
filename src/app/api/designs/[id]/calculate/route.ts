// POST /api/designs/:id/calculate — the estimation pipeline:
//   measurements → quantities (with wastage) → costs → persisted Estimate+Items.
// Delegates to the shared domain pipeline (backend = source of truth).

import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { ownedDesign, serializeEstimate } from "@/lib/api-helpers";
import { AppError, errorResponse } from "@/lib/errors";
import { calculateAndPersistEstimate, QuantityValidationError } from "@/lib/domain/estimatePipeline";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    await ownedDesign(user, id); // ownership check; pipeline re-validates
    const result = await calculateAndPersistEstimate(id);
    return NextResponse.json({
      estimate: serializeEstimate(result.estimate),
      measurements: result.measurements,
    });
  } catch (err) {
    if (err instanceof QuantityValidationError) {
      return errorResponse(new AppError({ status: 422, code: "CALCULATION_ERROR", message: err.message, userMessage: err.userMessage }));
    }
    return errorResponse(err);
  }
}

export const dynamic = "force-dynamic";
