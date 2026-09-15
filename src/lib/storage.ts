// StorageService abstraction. Development = local filesystem under STORAGE_ROOT.
// Production: swap LocalStorage for an S3-compatible adapter implementing the
// same interface (put/get/exists/remove) — no callers need to change.

import { createHash, randomBytes } from "crypto";
import { mkdir, readFile, writeFile, unlink, stat } from "fs/promises";
import path from "path";

export interface StorageService {
  put(key: string, data: Buffer, contentType: string): Promise<{ key: string; sizeBytes: number }>;
  get(key: string): Promise<Buffer>;
  exists(key: string): Promise<boolean>;
  remove(key: string): Promise<void>;
}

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
    return path.join(STORAGE_ROOT, safeKey(key));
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
}

export const storage: StorageService = new LocalStorageService();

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
