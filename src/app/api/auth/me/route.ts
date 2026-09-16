import { NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth";
import { errorResponse } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getAuthUser();
    return NextResponse.json({ user }, {
      headers: {
        // Never cache auth \u2014 but skip Vercel edge buffering so response streams back instantly.
        "Cache-Control": "no-store, private",
        "x-accel-buffering": "no",
      },
    });
  } catch (err) {
    return errorResponse(err);
  }
}
