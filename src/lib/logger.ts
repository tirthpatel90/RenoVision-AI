// Structured logger with request IDs. Never logs sensitive information
// (passwords, tokens, API keys are excluded by convention at call sites).

type Level = "debug" | "info" | "warn" | "error";

const LEVELS: Record<Level, number> = { debug: 0, info: 1, warn: 2, error: 3 };
const MIN_LEVEL = (process.env.LOG_LEVEL as Level) || "info";

const SENSITIVE_KEY_PATTERN =
  /^(password|token|secret|api_?key|apikey|authorization|cookie|session|credential|private_?key)$/i;
const COMPOUND_SENSITIVE_PATTERN =
  /(password|secret|api_?key|auth.*token|session.*id|session.*token|credential|private_?key)/i;

/**
 * Recursively sanitize metadata payloads before emitting to stdout/stderr.
 * Never mutates original object. Redacts keys matching sensitive keywords
 * and collapses raw data URLs so private image bytes aren't dumped into logs.
 */
export function redactMetadata<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (typeof value !== "object") {
    if (typeof value === "string" && value.startsWith("data:image/")) {
      return `[image data: ${value.slice(0, 30)}... (${value.length} chars)]` as unknown as T;
    }
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => redactMetadata(item)) as unknown as T;
  }

  const result: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEY_PATTERN.test(k) || COMPOUND_SENSITIVE_PATTERN.test(k)) {
      result[k] = "[REDACTED]";
    } else if (typeof v === "string" && v.startsWith("data:image/")) {
      result[k] = `[image data: ${v.slice(0, 30)}... (${v.length} chars)]`;
    } else if (v && typeof v === "object") {
      result[k] = redactMetadata(v);
    } else {
      result[k] = v;
    }
  }
  return result as T;
}

function emit(level: Level, scope: string, message: string, meta?: Record<string, unknown>) {
  if (LEVELS[level] < LEVELS[MIN_LEVEL]) return;
  const sanitizedMeta = meta ? redactMetadata(meta) : undefined;
  const line = {
    ts: new Date().toISOString(),
    level,
    scope,
    message,
    ...(sanitizedMeta ? { meta: sanitizedMeta } : {}),
  };
  const out = JSON.stringify(line);
  if (level === "error") console.error(out);
  else if (level === "warn") console.warn(out);
  else console.log(out);
}

export function createLogger(scope: string) {
  return {
    debug: (msg: string, meta?: Record<string, unknown>) => emit("debug", scope, msg, meta),
    info: (msg: string, meta?: Record<string, unknown>) => emit("info", scope, msg, meta),
    warn: (msg: string, meta?: Record<string, unknown>) => emit("warn", scope, msg, meta),
    error: (msg: string, meta?: Record<string, unknown>) => emit("error", scope, msg, meta),
  };
}

export function newRequestId(): string {
  return `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
