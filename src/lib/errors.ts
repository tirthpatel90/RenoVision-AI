// Structured API errors with sanitized responses.
// Never expose internal stack traces or private storage paths.

export class AppError extends Error {
  status: number;
  code: string;
  details?: unknown;
  userMessage: string; // human-friendly message shown in the UI

  constructor(opts: {
    status: number;
    code: string;
    message: string;
    userMessage?: string;
    details?: unknown;
  }) {
    super(opts.message);
    this.status = opts.status;
    this.code = opts.code;
    this.userMessage = opts.userMessage ?? opts.message;
    this.details = opts.details;
  }
}

export const Errors = {
  unauthorized: () =>
    new AppError({
      status: 401,
      code: "UNAUTHORIZED",
      message: "Authentication required",
      userMessage: "Please sign in to continue.",
    }),
  forbidden: () =>
    new AppError({
      status: 403,
      code: "FORBIDDEN",
      message: "Access denied",
      userMessage: "You don't have access to this resource.",
    }),
  notFound: (what: string) =>
    new AppError({
      status: 404,
      code: "NOT_FOUND",
      message: `${what} not found`,
      userMessage: `We couldn't find that ${what.toLowerCase()}. It may have been deleted.`,
    }),
  badRequest: (userMessage: string, details?: unknown) =>
    new AppError({ status: 400, code: "BAD_REQUEST", message: userMessage, userMessage, details }),
  validation: (userMessage: string, details?: unknown) =>
    new AppError({
      status: 422,
      code: "VALIDATION_ERROR",
      message: userMessage,
      userMessage,
      details,
    }),
  conflict: (userMessage: string) =>
    new AppError({ status: 409, code: "CONFLICT", message: userMessage, userMessage }),
  tooMany: (userMessage: string) =>
    new AppError({
      status: 429,
      code: "RATE_LIMITED",
      message: "Too many requests",
      userMessage,
    }),
  internal: (userMessage = "Something went wrong on our side. Please try again.") =>
    new AppError({ status: 500, code: "INTERNAL", message: userMessage, userMessage }),
  aiFailure: (userMessage: string) =>
    new AppError({ status: 502, code: "AI_SERVICE_FAILED", message: userMessage, userMessage }),
};

import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { createLogger } from "./logger";

const log = createLogger("api");

export function errorResponse(err: unknown, requestId?: string) {
  if (err instanceof AppError) {
    if (err.status >= 500) log.error(err.message, { code: err.code, requestId });
    return NextResponse.json(
      { error: { code: err.code, message: err.userMessage, details: err.details } },
      { status: err.status }
    );
  }
  if (err instanceof ZodError) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Some fields need your attention.",
          details: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
        },
      },
      { status: 422 }
    );
  }
  log.error("Unhandled error", { requestId, err: err instanceof Error ? err.message : String(err) });
  return NextResponse.json(
    {
      error: {
        code: "INTERNAL",
        message:
          "We hit an unexpected problem. Your work is saved — please try again, or refresh the page.",
      },
    },
    { status: 500 }
  );
}
