"use client";

// Step 1 — Upload exterior photo. Client pre-checks for instant feedback;
// the server re-validates everything (magic bytes, sharp decode, dims, size).

import { useRef, useState } from "react";
import { api, ApiError } from "@/lib/client/api";
import type { ProjectDetailDTO } from "@/lib/client/types";
import { Button } from "@/components/ui/button";
import { UploadCloud, ImageIcon, CheckCircle2, AlertTriangle, Loader2, ArrowRight, RotateCcw } from "lucide-react";

const MAX_BYTES = 20 * 1024 * 1024; // 20 MB (matches server)

// All formats Sharp can decode (covers portrait/landscape/any aspect ratio too)
const ACCEPTED_TYPES = new Set([
  "image/jpeg", "image/jpg", "image/png", "image/webp",
  "image/heic", "image/heif", "image/avif", "image/tiff", "image/bmp",
]);

export function UploadStep({
  project,
  onStep,
  refetch,
}: {
  project: ProjectDetailDTO;
  onStep: (step: string) => void;
  refetch: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploaded, setUploaded] = useState(false);

  const existing = project.images.find((i) => i.kind === "ORIGINAL");

  const handleFile = async (file: File) => {
    setError(null);

    // client-side pre-checks (server validates authoritatively)
    // Accept any image/* type — server sniffs real format from magic bytes
    if (file.type && !file.type.startsWith("image/") && !ACCEPTED_TYPES.has(file.type)) {
      setError("That file doesn't look like a photo. Please upload a JPG, PNG, HEIC, WebP or similar image.");
      return;
    }
    if (file.size > MAX_BYTES) {
      setError(`That photo is ${Math.round(file.size / 1024 / 1024)} MB — please keep it under 20 MB.`);
      return;
    }

    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      await api.upload(`/api/projects/${project.project.id}/images`, form);
      setUploaded(true);
      await refetch();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Upload failed. Please try again.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto">
      <div className="text-center">
        <h2 className="font-display text-2xl sm:text-3xl font-semibold">Upload your house photo</h2>
        <p className="mt-2 text-muted-foreground">
          A clear, front-facing photo works best. JPG, PNG, HEIC, WebP and more — portrait or landscape, up to 20 MB.
        </p>
      </div>

      <div className="mt-8 grid sm:grid-cols-3 gap-3 text-sm">
        <Tip icon="camera">Shoot in daylight, facing the facade directly</Tip>
        <Tip icon="frame">The house should fill most of the frame</Tip>
        <Tip icon="eye">Avoid heavy obstruction from trees or vehicles</Tip>
      </div>

      <div
        role="button"
        tabIndex={0}
        aria-label="Upload photo: drag and drop or click to browse"
        className={`mt-8 rounded-2xl border-2 border-dashed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
          dragOver ? "border-primary bg-primary/5" : "border-border hover:border-primary/50 hover:bg-secondary/40"
        } ${uploading ? "opacity-60 pointer-events-none" : ""}`}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const file = e.dataTransfer.files?.[0];
          if (file) handleFile(file);
        }}
      >
        <div className="px-6 py-14 flex flex-col items-center text-center">
          {uploading ? (
            <>
              <Loader2 className="h-10 w-10 animate-spin text-primary" aria-hidden />
              <p className="mt-4 font-medium">Uploading &amp; validating your photo…</p>
              <p className="mt-1 text-sm text-muted-foreground">Checking format, dimensions and readability</p>
            </>
          ) : (
            <>
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <UploadCloud className="h-7 w-7" aria-hidden />
              </span>
              <p className="mt-4 font-medium">Drag &amp; drop your house photo here</p>
              <p className="mt-1 text-sm text-muted-foreground">or click to browse — JPG, PNG, HEIC, WebP… up to 20 MB</p>
              <input
                ref={inputRef}
                type="file"
                accept="image/*,.heic,.heif"
                className="sr-only"
                aria-hidden
                tabIndex={-1}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFile(file);
                  e.target.value = "";
                }}
              />
            </>
          )}
        </div>
      </div>

      {error ? (
        <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3" role="alert">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden />
          <p className="text-sm text-destructive">{error}</p>
        </div>
      ) : null}

      {(uploaded || existing) && !uploading ? (
        <div className="mt-6 rounded-xl border border-border bg-card overflow-hidden">
          <div className="flex flex-col sm:flex-row">
            {existing ? (
              <img
                src={existing.url}
                alt="Uploaded house exterior"
                className="sm:w-64 aspect-[16/10] sm:aspect-auto object-cover"
              />
            ) : null}
            <div className="flex-1 p-5">
              <div className="flex items-center gap-2 text-primary">
                <CheckCircle2 className="h-5 w-5" aria-hidden />
                <p className="font-medium">Photo uploaded &amp; validated</p>
              </div>
              {existing ? (
                <p className="mt-1.5 text-sm text-muted-foreground">
                  {existing.width} × {existing.height} px · {(existing.sizeBytes / 1024).toFixed(0)} KB
                  {uploaded ? " — stored and ready for analysis." : " — currently in use."}
                </p>
              ) : null}
              <div className="mt-4 flex flex-wrap gap-2.5">
                <Button onClick={() => onStep("analyze")}>
                  Continue to photo check <ArrowRight className="h-4 w-4 ml-1.5" aria-hidden />
                </Button>
                <Button variant="outline" onClick={() => inputRef.current?.click()} disabled={uploading}>
                  <RotateCcw className="h-4 w-4 mr-1.5" aria-hidden /> Upload a different photo
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <input
        ref={inputRef}
        type="file"
        accept="image/*,.heic,.heif"
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFile(file);
          e.target.value = "";
        }}
      />
    </div>
  );
}

function Tip({ icon, children }: { icon: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-border/70 bg-card px-3.5 py-3 flex items-start gap-2.5 text-muted-foreground">
      <span aria-hidden>{icon === "camera" ? "📷" : icon === "frame" ? "🖼️" : "👀"}</span>
      <span>{children}</span>
    </div>
  );
}

// silence unused import warning for ImageIcon (kept for future thumbnails)
void ImageIcon;
