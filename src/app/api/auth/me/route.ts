import { NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth";
import { errorResponse } from "@/lib/errors";

export async function GET() {
  try {
    const user = await getAuthUser();
    return NextResponse.json({ user });
  } catch (err) {
    return errorResponse(err);
  }
}
