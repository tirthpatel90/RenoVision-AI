import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { hashPassword, validatePassword, validateEmail, createSession, setSessionCookie } from "@/lib/auth";
import { Errors, errorResponse } from "@/lib/errors";
import { rateLimit, clientKey } from "@/lib/rateLimit";
import { createLogger } from "@/lib/logger";

const log = createLogger("auth:register");

const schema = z.object({
  name: z.string().trim().min(1, "Please tell us your name.").max(80),
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  password: z.string().min(8, "Password must be at least 8 characters."),
});

export async function POST(req: NextRequest) {
  try {
    const rl = rateLimit(clientKey(req, "register"), 10, 60_000);
    if (!rl.ok) throw Errors.tooMany("Too many sign-up attempts. Please wait a minute and try again.");

    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      throw Errors.validation("Please check the highlighted fields.", parsed.error.issues);
    }
    const { name, email, password } = parsed.data;

    if (!validateEmail(email)) throw Errors.validation("Enter a valid email address.");
    const pwError = validatePassword(password);
    if (pwError) throw Errors.validation(pwError);

    const existing = await db.user.findUnique({ where: { email } });
    if (existing) {
      throw Errors.conflict("An account with this email already exists. Try signing in instead.");
    }

    const user = await db.user.create({
      data: { name, email, passwordHash: hashPassword(password) },
    });

    const { token, expiresAt } = await createSession(user.id);
    await setSessionCookie(token, expiresAt);
    log.info("user registered", { userId: user.id });
    return NextResponse.json({ user: { id: user.id, email: user.email, name: user.name, isDemo: false } });
  } catch (err) {
    return errorResponse(err);
  }
}
