import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { verifyPassword, createSession, setSessionCookie } from "@/lib/auth";
import { AppError, Errors, errorResponse } from "@/lib/errors";
import { rateLimit, clientKey } from "@/lib/rateLimit";
import { createLogger } from "@/lib/logger";

const log = createLogger("auth:login");

const schema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

export async function POST(req: NextRequest) {
  try {
    const rl = rateLimit(clientKey(req, "login"), 15, 60_000);
    if (!rl.ok) throw Errors_invalidCredentials();

    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw Errors.validation("Please check the highlighted fields.", parsed.error.issues);

    const { email, password } = parsed.data;
    const user = await db.user.findUnique({ where: { email } });
    if (!user || !verifyPassword(password, user.passwordHash)) {
      throw Errors_invalidCredentials();
    }

    const { token, expiresAt } = await createSession(user.id);
    await setSessionCookie(token, expiresAt);
    log.info("user logged in", { userId: user.id });
    return NextResponse.json({ user: { id: user.id, email: user.email, name: user.name, isDemo: user.isDemo } });
  } catch (err) {
    return errorResponse(err);
  }
}

function Errors_invalidCredentials() {
  return new AppError({
    status: 401,
    code: "INVALID_CREDENTIALS",
    message: "Invalid credentials",
    userMessage: "Email or password is incorrect. Please try again.",
  });
}
