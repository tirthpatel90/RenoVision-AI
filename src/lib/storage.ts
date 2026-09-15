// StorageService abstraction.
// Development: LocalStorageService (local filesystem under STORAGE_ROOT).
// Production: SupabaseStorageService (Supabase Storage, private bucket, signed URL delivery).
//
// All callers use the same interface — no caller changes needed for the provider swap.
// SUPABASE_SERVICE_KEY is server-only — never exposed to the browser.

import { createHash, randomBytes } from "crypto";
import { mkdir, readFile, writeFile, unlink, stat } from "fs/promises";
import path from "path";

// ─── Interface ────────────────────────────────────────────────────────────────

export interface StorageService {
  put(key: string, data: Buffer, contentType: string): Promise<{ key: string; sizeBytes: number }>;
  get(key: string): Promise<Buffer>;
  exists(key: string): Promise<boolean>;
  remove(key: string): Promise<void>;
  getSignedUrl(key: string, expiresIn?: number): Promise<string>;
}

// ─── Local filesystem (development fallback) ──────────────────────────────────

const STORAGE_ROOT = process.env.STORAGE_ROOT || path.join(process.cwd(), "storage");

function safeKey(key: string): string {
  // prevent path traversal: keys are [a-zA-Z0-9/_-] only
  if (!/^[a-zA-Z0-9/_\-\.]+$/.test(key) || key.includes("..")) {
    throw new Error("Invalid storage key");
  }
  return key;
}

class LocalStorageService implements StorageService {
  private resolve(key: string) {
    // turbopackIgnore: LocalStorageService is dev-only; Supabase is used in production.
    return path.join(/*turbopackIgnore: true*/ STORAGE_ROOT, safeKey(key));
  }

  async put(key: string, data: Buffer): Promise<{ key: string; sizeBytes: number }> {
    const p = this.resolve(key);
    await mkdir(path.dirname(p), { recursive: true });
    await writeFile(p, data);
    return { key, sizeBytes: data.length };
  }

  async get(key: string): Promise<Buffer> {
    return readFile(this.resolve(key));
  }

  async exists(key: string): Promise<boolean> {
    try {
      await stat(this.resolve(key));
      return true;
    } catch {
      return false;
    }
  }

  async remove(key: string): Promise<void> {
    try {
      await unlink(this.resolve(key));
    } catch {
      // already gone
    }
  }

  async getSignedUrl(key: string, _expiresIn?: number): Promise<string> {
    // In local dev, return the internal API route that already serves the file.
    // This keeps the file/report routes consistent (they redirect to this URL).
    return `/api/storage-local/${encodeURIComponent(key)}`;
  }
}

// ─── Supabase Storage (production) ────────────────────────────────────────────

class SupabaseStorageService implements StorageService {
  private client: import("@supabase/storage-js").StorageClient;
  private bucket: string;

  constructor() {
    // Lazy import to avoid loading Supabase in environments where it's not configured.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { StorageClient } = require("@supabase/storage-js") as typeof import("@supabase/storage-js");
    const url = process.env.SUPABASE_URL!;
    const key = process.env.SUPABASE_SERVICE_KEY!;
    this.bucket = process.env.SUPABASE_STORAGE_BUCKET || "renovision";
    this.client = new StorageClient(`${url}/storage/v1`, {
      apikey: key,
      Authorization: `Bearer ${key}`,
    });
  }

  async put(key: string, data: Buffer, contentType: string): Promise<{ key: string; sizeBytes: number }> {
    const { error } = await this.client.from(this.bucket).upload(key, data, {
      contentType,
      upsert: true,
    });
    if (error) throw new Error(`Storage put failed for key "${key}": ${error.message}`);
    return { key, sizeBytes: data.length };
  }

  async get(key: string): Promise<Buffer> {
    const { data, error } = await this.client.from(this.bucket).download(key);
    if (error) throw new Error(`Storage get failed for key "${key}": ${error.message}`);
    const arrayBuffer = await (data as Blob).arrayBuffer();
    return Buffer.from(arrayBuffer);
  }

  async exists(key: string): Promise<boolean> {
    // Use download and check for error — the most reliable approach with Supabase Storage.
    const { error } = await this.client.from(this.bucket).download(key);
    return !error;
  }

  async remove(key: string): Promise<void> {
    const { error } = await this.client.from(this.bucket).remove([key]);
    if (error) {
      // Log but don't throw — matches LocalStorageService behaviour (silent on already-gone).
      console.warn(`Storage remove failed for key "${key}": ${error.message}`);
    }
  }

  async getSignedUrl(key: string, expiresIn = 3600): Promise<string> {
    const { data, error } = await this.client.from(this.bucket).createSignedUrl(key, expiresIn);
    if (error || !data?.signedUrl) {
      throw new Error(`Storage signed URL failed for key "${key}": ${error?.message ?? "no URL returned"}`);
    }
    return data.signedUrl;
  }
}

// ─── Singleton export ─────────────────────────────────────────────────────────
// Automatically selects provider based on environment.
// If SUPABASE_URL and SUPABASE_SERVICE_KEY are present → Supabase.
// Otherwise → local filesystem (safe for development and local testing).

export const storage: StorageService =
  process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_KEY
    ? new SupabaseStorageService()
    : new LocalStorageService();

// ─── Helpers (unchanged public API) ──────────────────────────────────────────

export function newStorageKey(
  namespace: string,
  originalName: string | undefined,
  ext: "jpg" | "png"
): string {
  const rand = randomBytes(8).toString("hex");
  const stamp = Date.now().toString(36);
  return `${namespace}/${stamp}_${rand}.${ext}`;
}

export function contentTypeForKey(key: string): string {
  if (key.endsWith(".png")) return "image/png";
  return "image/jpeg";
}

export function checksum(data: Buffer): string {
  return createHash("sha256").update(data).digest("hex").slice(0, 16);
}
