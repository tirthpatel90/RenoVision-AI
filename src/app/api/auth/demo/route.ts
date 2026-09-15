// One-click demo login ("Explore Demo" CTA). Uses the shared seeded demo
// account — clearly labeled in the UI as a shared demo.

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { createSession, setSessionCookie } from "@/lib/auth";
import { Errors, errorResponse } from "@/lib/errors";
import { rateLimit, clientKey } from "@/lib/rateLimit";

const DEMO_EMAIL = "demo@renovateai.app";

export async function POST(req: NextRequest) {
  try {
    const rl = rateLimit(clientKey(req, "demo"), 30, 60_000);
    if (!rl.ok) throw Errors.tooMany("Too many requests. Please wait a moment.");

    const user = await db.user.findUnique({ where: { email: DEMO_EMAIL } });
    if (!user) throw Errors.notFound("Demo account");

    const { token, expiresAt } = await createSession(user.id);
    await setSessionCookie(token, expiresAt);
    return NextResponse.json({ user: { id: user.id, email: user.email, name: user.name, isDemo: true } });
  } catch (err) {
    return errorResponse(err);
  }
}
