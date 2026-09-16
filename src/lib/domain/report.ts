// ReportService — professional server-side PDF generation (pdf-lib).
// Uses the same authoritative backend data as the UI (never stale frontend state).
// Embeds DejaVuSans for full ₹ (INR) glyph support.

import { PDFDocument, StandardFonts, rgb, PDFFont, PDFPage, PDFImage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { readFile } from "fs/promises";
import { existsSync } from "fs";
import path from "path";
import sharp from "sharp";
import { formatINR } from "../money";

const FONT_CANDIDATES: Array<{ regular: string; bold: string }> = [
  // Windows font paths
  { regular: "C:\\Windows\\Fonts\\segoeui.ttf", bold: "C:\\Windows\\Fonts\\segoeuib.ttf" },
  { regular: "C:\\Windows\\Fonts\\arial.ttf", bold: "C:\\Windows\\Fonts\\arialbd.ttf" },
  // Linux font paths
  { regular: "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", bold: "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" },
  { regular: "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf", bold: "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf" },
];

const INK = rgb(0.16, 0.15, 0.14);
const MUTED = rgb(0.45, 0.43, 0.4);
const ACCENT = rgb(0.55, 0.35, 0.13); // bronze
const LINE = rgb(0.85, 0.83, 0.8);
const SOFT = rgb(0.97, 0.96, 0.94);

export interface ReportRegionAssignment {
  regionLabel: string;
  regionType: string;
  materialName: string;
  materialCategory: string;
  colorName?: string | null;
  finish?: string | null;
}

export interface ReportEstimateItem {
  regionLabel: string;
  regionType: string;
  materialName: string;
  surfaceArea: number;
  isLinear: boolean;
  baseQuantity: number;
  wastagePercent: number;
  wastageQuantity: number;
  finalQuantity: number;
  unit: string;
  materialRate: number;
  materialCost: number;
  laborRate: number;
  laborCost: number;
  subtotal: number;
  confidence: string;
}

export interface ReportData {
  projectName: string;
  projectDescription?: string | null;
  designName: string;
  clientName: string;
  clientEmail: string;
  generatedAt: Date;
  originalImage: Buffer;
  redesignImage?: Buffer | null;
  assignments: ReportRegionAssignment[];
  measurements: {
    confidence: string;
    assumptions: string[];
    referenceUsed?: { label: string; widthFt?: number; heightFt?: number; auto: boolean } | null;
    regions: Array<{ label: string; type: string; areaSqft: number; lengthFt?: number; confidence: string }>;
    wall: { gross: number; openings: number; net: number; confidence: string };
  };
  estimate: {
    items: ReportEstimateItem[];
    categoryTotals: Array<{ category: string; materialCost: number; laborCost: number; subtotal: number }>;
    totalMaterialCost: number;
    totalLaborCost: number;
    grandTotal: number;
    lowEstimate: number;
    highEstimate: number;
    totalArea: number;
    assumptions: string[];
  };
}

const CATEGORY_LABELS: Record<string, string> = {
  PAINT: "Paint",
  STONE_CLADDING: "Stone Cladding",
  TILES: "Tiles",
  TEXTURE: "Texture Finish",
  GLASS_RAILING: "Glass Railing",
  METAL_RAILING: "Metal Railing",
  PANELS: "Panels",
};

const CONF_LABELS: Record<string, string> = { HIGH: "High", MODERATE: "Moderate", LOW: "Low" };

class Doc {
  doc!: PDFDocument;
  font!: PDFFont;
  bold!: PDFFont;
  page!: PDFPage;
  y = 0;
  pageCount = 0;
  isStandardFont = false;
  readonly width = 595.28; // A4
  readonly height = 841.89;
  readonly margin = 48;

  async init() {
    this.doc = await PDFDocument.create();
    let loaded = false;

    for (const candidate of FONT_CANDIDATES) {
      if (existsSync(/*turbopackIgnore: true*/ candidate.regular) && existsSync(/*turbopackIgnore: true*/ candidate.bold)) {
        try {
          this.doc.registerFontkit(fontkit);
          const [regular, bold] = await Promise.all([
            this.doc.embedFont(await readFile(/*turbopackIgnore: true*/ candidate.regular)),
            this.doc.embedFont(await readFile(/*turbopackIgnore: true*/ candidate.bold)),
          ]);
          this.font = regular;
          this.bold = bold;
          loaded = true;
          break;
        } catch {
          // try next candidate
        }
      }
    }

    if (!loaded) {
      this.isStandardFont = true;
      this.font = await this.doc.embedFont(StandardFonts.Helvetica);
      this.bold = await this.doc.embedFont(StandardFonts.HelveticaBold);
    }

    this.newPage();
  }

  newPage() {
    this.page = this.doc.addPage([this.width, this.height]);
    this.pageCount++;
    this.y = this.height - this.margin;
  }

  ensureSpace(needed: number) {
    if (this.y - needed < this.margin + 24) this.newPage();
  }

  sanitize(t: string): string {
    if (!t) return "";
    let s = String(t)
      .replace(/₹/g, "Rs. ")
      .replace(/−/g, "-")
      .replace(/≈/g, "~")
      .replace(/[“”]/g, '"')
      .replace(/[‘’]/g, "'")
      .replace(/[–—]/g, "-")
      .replace(/•/g, "*")
      .replace(/·/g, "-")
      .replace(/×/g, "x");
    if (this.isStandardFont) {
      // Replace any character outside printable WinAnsi / ASCII with safe space
      s = s.replace(/[^\x20-\x7E\xA0-\xFF]/g, " ");
    }
    return s;
  }

  safeWidth(f: PDFFont, text: string, size: number): number {
    try {
      return f.widthOfTextAtSize(text, size);
    } catch {
      const ascii = text.replace(/[^\x20-\x7E]/g, " ");
      try {
        return f.widthOfTextAtSize(ascii, size);
      } catch {
        return text.length * size * 0.5;
      }
    }
  }

  safeDrawText(text: string, opts: { x: number; y: number; size: number; font: PDFFont; color?: ReturnType<typeof rgb> }) {
    try {
      this.page.drawText(text, opts);
    } catch {
      const ascii = text.replace(/[^\x20-\x7E]/g, " ");
      try {
        this.page.drawText(ascii, opts);
      } catch {
        // Fallback: omit text rather than aborting report generation
      }
    }
  }

  text(t: string, opts: { size?: number; bold?: boolean; color?: ReturnType<typeof rgb>; x?: number; maxW?: number } = {}) {
    const cleanText = this.sanitize(t);
    const size = opts.size ?? 10;
    const f = opts.bold ? this.bold : this.font;
    const x = opts.x ?? this.margin;
    const maxW = opts.maxW ?? this.width - this.margin * 2;
    const lines = this.wrap(cleanText, f, size, maxW);
    for (const line of lines) {
      this.ensureSpace(size + 6);
      this.safeDrawText(line, { x, y: this.y - size, size, font: f, color: opts.color ?? INK });
      this.y -= size + 4.5;
    }
  }

  wrap(t: string, font: PDFFont, size: number, maxW: number): string[] {
    const clean = this.sanitize(t);
    const words = clean.split(/\s+/);
    const lines: string[] = [];
    let cur = "";
    for (const w of words) {
      const test = cur ? `${cur} ${w}` : w;
      if (this.safeWidth(font, test, size) > maxW && cur) {
        lines.push(cur);
        cur = w;
      } else {
        cur = test;
      }
    }
    if (cur) lines.push(cur);
    return lines.length ? lines : [""];
  }

  sectionTitle(title: string) {
    this.ensureSpace(48);
    this.y -= 14;
    const clean = this.sanitize(title).toUpperCase();
    this.safeDrawText(clean, {
      x: this.margin,
      y: this.y - 12,
      size: 11,
      font: this.bold,
      color: ACCENT,
    });
    this.y -= 20;
    this.page.drawLine({
      start: { x: this.margin, y: this.y },
      end: { x: this.width - this.margin, y: this.y },
      thickness: 1,
      color: LINE,
    });
    this.y -= 12;
  }

  row(cells: Array<{ text: string; align?: "left" | "right"; bold?: boolean; color?: ReturnType<typeof rgb> }>, widths: number[], size = 8.5, bg = false) {
    const rowH = 16;
    this.ensureSpace(rowH + 2);
    if (bg) {
      this.page.drawRectangle({
        x: this.margin,
        y: this.y - rowH + 4,
        width: this.width - this.margin * 2,
        height: rowH,
        color: SOFT,
      });
    }
    let x = this.margin + 4;
    cells.forEach((c, i) => {
      const w = widths[i];
      const f = c.bold ? this.bold : this.font;
      const clean = this.sanitize(c.text);
      const tw = this.safeWidth(f, clean, size);
      const tx = c.align === "right" ? x + w - tw - 4 : x;
      this.safeDrawText(clean.slice(0, 60), {
        x: tx,
        y: this.y - rowH + 8,
        size,
        font: f,
        color: c.color ?? INK,
      });
      x += w;
    });
    this.y -= rowH;
    this.page.drawLine({
      start: { x: this.margin, y: this.y + 4 },
      end: { x: this.width - this.margin, y: this.y + 4 },
      thickness: 0.4,
      color: LINE,
    });
  }

  async embedImageSafe(buf: Buffer): Promise<PDFImage | null> {
    if (!buf || buf.length < 4) return null;
    try {
      // Downsample to max 1200px and compress to JPEG for fast, compact PDFs
      const jpegBuf = await sharp(buf, { failOn: "none" })
        .resize(1200, 1200, { fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 80 })
        .toBuffer();
      return await this.doc.embedJpg(jpegBuf);
    } catch {
      try {
        if (buf[0] === 0x89 && buf[1] === 0x50) return await this.doc.embedPng(buf);
        if (buf[0] === 0xff && buf[1] === 0xd8) return await this.doc.embedJpg(buf);
        const jpegBuf = await sharp(buf, { failOn: "none" }).jpeg({ quality: 80 }).toBuffer();
        return await this.doc.embedJpg(jpegBuf);
      } catch {
        return null;
      }
    }
  }

  async image(buf: Buffer, maxW: number, maxH: number): Promise<{ w: number; h: number }> {
    const img = await this.embedImageSafe(buf);
    if (!img) return { w: 0, h: 0 };
    const scale = Math.min(maxW / img.width, maxH / img.height, 1);
    const w = img.width * scale;
    const h = img.height * scale;
    this.ensureSpace(h + 12);
    this.page.drawImage(img, { x: this.margin, y: this.y - h, width: w, height: h });
    this.y -= h + 12;
    return { w, h };
  }
}

export async function generateRenovationReport(data: ReportData): Promise<Buffer> {
  const d = new Doc();
  await d.init();

  // ============ COVER ============
  d.y = d.height - 120;
  d.safeDrawText("EXTERIOR RENOVATION PLAN", { x: d.margin, y: d.y, size: 10, font: d.bold, color: ACCENT });
  d.y -= 34;
  const titleLines = d.wrap(data.projectName, d.bold, 30, d.width - d.margin * 2);
  for (const line of titleLines) {
    d.safeDrawText(line, { x: d.margin, y: d.y - 30, size: 30, font: d.bold, color: INK });
    d.y -= 38;
  }
  d.y -= 6;
  d.text(`Design concept: ${data.designName}`, { size: 12, color: MUTED });
  d.text(
    `Prepared for ${data.clientName} (${data.clientEmail}) · ${data.generatedAt.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}`,
    { size: 10, color: MUTED }
  );
  d.y -= 10;
  if (data.redesignImage) {
    await d.image(data.redesignImage, d.width - d.margin * 2, 340);
  } else if (data.originalImage) {
    await d.image(data.originalImage, d.width - d.margin * 2, 340);
  }
  d.text("AI-assisted pre-construction planning report — advisory only", { size: 8.5, color: MUTED });

  // ============ PROJECT OVERVIEW ============
  d.newPage();
  d.sectionTitle("Project Overview");
  if (data.projectDescription) d.text(data.projectDescription, { size: 10, color: MUTED });
  d.y -= 4;
  const halfW = (d.width - d.margin * 2 - 12) / 2;
  const ogH = 170;
  // original
  d.text("BEFORE — Original", { size: 9, bold: true });
  {
    const img = await d.embedImageSafe(data.originalImage);
    if (img) {
      const scale = Math.min(halfW / img.width, ogH / img.height, 1);
      d.page.drawImage(img, { x: d.margin, y: d.y - img.height * scale, width: img.width * scale, height: img.height * scale });
      d.y -= Math.max(ogH, img.height * scale) + 16;
    }
  }
  if (data.redesignImage) {
    d.text("AFTER — Renovation concept", { size: 9, bold: true });
    const img = await d.embedImageSafe(data.redesignImage);
    if (img) {
      const scale = Math.min(halfW / img.width, ogH / img.height, 1);
      d.page.drawImage(img, { x: d.margin, y: d.y - img.height * scale, width: img.width * scale, height: img.height * scale });
      d.y -= Math.max(ogH, img.height * scale) + 16;
    }
  }

  // ============ DESIGN SPECIFICATION ============
  d.sectionTitle("Design Specification");
  const specW = [170, 90, 140, 100];
  d.row([{ text: "Region", bold: true }, { text: "Type", bold: true }, { text: "Material", bold: true }, { text: "Color / Finish", bold: true }], specW, 8.5, true);
  for (const a of data.assignments) {
    d.row(
      [
        { text: a.regionLabel },
        { text: a.regionType },
        { text: a.materialName },
        { text: [a.colorName, a.finish].filter(Boolean).join(" · ") || "—" },
      ],
      specW
    );
  }

  // ============ MEASUREMENTS ============
  d.sectionTitle("Surface Measurements (Estimated)");
  if (data.measurements.referenceUsed) {
    const r = data.measurements.referenceUsed;
    d.text(
      `Scale reference: ${r.label}${r.widthFt ? ` — ${r.widthFt} ft wide${r.heightFt ? ` × ${r.heightFt} ft high` : ""}` : ""} (${r.auto ? "assumed" : "provided by you"})`,
      { size: 9, color: MUTED }
    );
  }
  d.text(`Overall measurement confidence: ${CONF_LABELS[data.measurements.confidence] ?? data.measurements.confidence}`, { size: 9, color: MUTED });
  d.y -= 4;
  const mW = [190, 100, 90, 100];
  d.row([{ text: "Region", bold: true }, { text: "Area (sq.ft)", align: "right", bold: true }, { text: "Length (ft)", align: "right", bold: true }, { text: "Confidence", align: "right", bold: true }], mW, 8.5, true);
  for (const r of data.measurements.regions) {
    d.row(
      [
        { text: `${r.label} (${r.type.toLowerCase()})` },
        { text: r.areaSqft ? r.areaSqft.toLocaleString("en-IN") : "—", align: "right" },
        { text: r.lengthFt ? r.lengthFt.toLocaleString("en-IN") : "—", align: "right" },
        { text: CONF_LABELS[r.confidence] ?? r.confidence, align: "right" },
      ],
      mW
    );
  }
  d.row(
    [
      { text: "Net paintable wall area", bold: true },
      { text: `${data.measurements.wall.net.toLocaleString("en-IN")}`, align: "right", bold: true },
      { text: `gross ${data.measurements.wall.gross.toLocaleString("en-IN")} - openings ${data.measurements.wall.openings.toLocaleString("en-IN")}`, align: "right" },
      { text: CONF_LABELS[data.measurements.wall.confidence] ?? "", align: "right" },
    ],
    mW,
    8.5,
    true
  );

  // ============ QUANTITIES ============
  d.sectionTitle("Material Quantities & Wastage");
  const qW = [130, 60, 70, 60, 70, 60, 65];
  d.row(
    [
      { text: "Region", bold: true },
      { text: "Area", align: "right", bold: true },
      { text: "Base Qty", align: "right", bold: true },
      { text: "Wastage", align: "right", bold: true },
      { text: "Final Qty", align: "right", bold: true },
      { text: "Unit", align: "right", bold: true },
      { text: "Confidence", align: "right", bold: true },
    ],
    qW,
    8,
    true
  );
  for (const it of data.estimate.items) {
    d.row(
      [
        { text: `${it.regionLabel}` },
        { text: it.isLinear ? `${it.finalQuantity} r.ft` : Math.round(it.surfaceArea).toLocaleString("en-IN"), align: "right" },
        { text: it.baseQuantity.toLocaleString("en-IN"), align: "right" },
        { text: `${it.wastagePercent}% (+${it.wastageQuantity.toLocaleString("en-IN")})`, align: "right" },
        { text: it.finalQuantity.toLocaleString("en-IN"), align: "right", bold: true },
        { text: it.unit, align: "right" },
        { text: CONF_LABELS[it.confidence] ?? "", align: "right" },
      ],
      qW,
      8
    );
  }

  // ============ COST ESTIMATE ============
  d.sectionTitle("Cost Estimate");
  const cW = [150, 110, 110, 110];
  d.row([{ text: "Category", bold: true }, { text: "Material", align: "right", bold: true }, { text: "Labor", align: "right", bold: true }, { text: "Subtotal", align: "right", bold: true }], cW, 9, true);
  for (const c of data.estimate.categoryTotals) {
    d.row(
      [
        { text: CATEGORY_LABELS[c.category] ?? c.category },
        { text: formatINR(c.materialCost), align: "right" },
        { text: formatINR(c.laborCost), align: "right" },
        { text: formatINR(c.subtotal), align: "right", bold: true },
      ],
      cW
    );
  }
  d.row(
    [
      { text: "TOTAL", bold: true },
      { text: formatINR(data.estimate.totalMaterialCost), align: "right", bold: true },
      { text: formatINR(data.estimate.totalLaborCost), align: "right", bold: true },
      { text: formatINR(data.estimate.grandTotal), align: "right", bold: true },
    ],
    cW,
    9.5,
    true
  );
  d.y -= 6;
  d.text(
    `Estimated range: ${formatINR(data.estimate.lowEstimate)} - ${formatINR(data.estimate.highEstimate)}  ·  Total renovated area ~ ${data.estimate.totalArea.toLocaleString("en-IN")} sq.ft`,
    { size: 9.5, bold: true, color: ACCENT }
  );

  // per-line detail
  d.sectionTitle("Cost Line Items");
  const lW = [110, 105, 75, 75, 85];
  d.row(
    [
      { text: "Region", bold: true },
      { text: "Material", bold: true },
      { text: "Material Cost", align: "right", bold: true },
      { text: "Labor Cost", align: "right", bold: true },
      { text: "Subtotal", align: "right", bold: true },
    ],
    lW,
    8,
    true
  );
  for (const it of data.estimate.items) {
    d.row(
      [
        { text: it.regionLabel },
        { text: it.materialName },
        { text: formatINR(it.materialCost), align: "right" },
        { text: formatINR(it.laborCost), align: "right" },
        { text: formatINR(it.subtotal), align: "right" },
      ],
      lW,
      8
    );
  }

  // ============ ASSUMPTIONS ============
  d.sectionTitle("Assumptions");
  const allAssumptions = [
    ...data.measurements.assumptions.map((a) => `Measurement — ${a}`),
    ...data.estimate.assumptions.map((a) => `Costing — ${a}`),
  ];
  for (const a of allAssumptions) {
    d.text(`•  ${a}`, { size: 8.8, color: MUTED });
  }

  // ============ LIMITATIONS ============
  d.sectionTitle("Limitations");
  const limitations = [
    "Visual measurements are approximate. Camera perspective, unknown true dimensions, occlusion by trees/vehicles, unusual architecture and image quality all affect accuracy.",
    "This report is generated from a single photograph and a single-scale model; parts of the facade at different distances carry higher error.",
    "Quantities include stated wastage allowances but actual site consumption may differ.",
    "This is not a structural engineering assessment and does not certify safety, compliance or structural adequacy.",
    "No interior design, structural calculations, or architectural drawings are included.",
  ];
  for (const l of limitations) d.text(`•  ${l}`, { size: 8.8, color: MUTED });

  // ============ DISCLAIMER ============
  d.sectionTitle("Advisory Disclaimer");
  d.text(
    "This report is an AI-assisted pre-construction planning estimate. Cost estimates are advisory and should be verified with local suppliers and contractors. Rates vary by city, market conditions and site specifics. Obtain formal quotations before committing to any construction work.",
    { size: 9, color: MUTED }
  );
  d.y -= 8;
  d.text(
    `Generated ${data.generatedAt.toLocaleString("en-IN")} · ${data.projectName} · ${data.designName}`,
    { size: 8, color: MUTED }
  );

  const bytes = await d.doc.save();
  return Buffer.from(bytes);
}
