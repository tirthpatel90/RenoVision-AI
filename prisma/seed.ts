// Seed: material catalog + demo user + sample project (runs the REAL AI pipeline:
// quality analysis → segmentation → design assignments → visualization → estimate).
// Development/demo data only — clearly separated from production behavior.
//
//   bun prisma/seed.ts

import { db } from "../src/lib/db";
import { hashPassword } from "../src/lib/auth";
import { storage } from "../src/lib/storage";
import { analyzeImageQuality } from "../src/lib/ai/quality";
import { detectRegions } from "../src/lib/ai/segmentation";
import { generateVisualization } from "../src/lib/ai/visualization";
import { polygonArea } from "../src/lib/geometry";
import { calculateAndPersistEstimate } from "../src/lib/domain/estimatePipeline";
import sharp from "sharp";
import { readFile } from "fs/promises";

const log = (msg: string) => console.log(`[seed] ${msg}`);

// ===================== MATERIAL CATALOG =====================
// Rates are indicative Indian market rates (INR, 2024-25 metro average).
// coverage = sq.ft covered per unit (paint: per litre for 2 coats).

interface MaterialSeed {
  slug: string;
  name: string;
  category: string;
  description: string;
  finish: string;
  unit: string;
  coverage: number | null;
  coverageNote: string;
  wastagePercent: number;
  materialRate: number;
  laborRate: number;
  laborBasis: string;
  durabilityRating: number;
  maintenanceRating: number;
  suitableSurfaces: string[];
  colorOptions: Array<{ name: string; hex: string }>;
  advantages: string[];
  limitations: string[];
  recommendedUsage: string;
  swatchColors: string[];
  sortOrder: number;
}

const PAINT_COLORS = [
  { name: "Warm White", hex: "#F5EFE6" },
  { name: "Ivory Cream", hex: "#EFE3C8" },
  { name: "Terracotta", hex: "#C36B4A" },
  { name: "Sage Green", hex: "#9CAF88" },
  { name: "Sky Grey", hex: "#B8C4C9" },
  { name: "Charcoal", hex: "#4A4E51" },
];

const MATERIALS: MaterialSeed[] = [
  // ---------- PAINT ----------
  {
    slug: "premium-exterior-acrylic",
    name: "Premium Exterior Acrylic Emulsion",
    category: "PAINT",
    description: "High-performance 100% acrylic emulsion with elastomeric binders that bridge hairline cracks and resist alkali attack. The workhorse of Indian exterior repaints.",
    finish: "Smooth Matte",
    unit: "L",
    coverage: 130,
    coverageNote: "≈ 130 sq.ft per litre for 2 coats on prepped plaster",
    wastagePercent: 5,
    materialRate: 320,
    laborRate: 12,
    laborBasis: "per_sqft",
    durabilityRating: 4,
    maintenanceRating: 2,
    suitableSurfaces: ["WALL", "PARAPET", "ROOF_EDGE"],
    colorOptions: PAINT_COLORS,
    advantages: ["Excellent UV and monsoon resistance", "Covers dark shades in 2 coats", "10-12 year repainting cycle", "Easy touch-ups"],
    limitations: ["Needs surface preparation and primer", "Shows on unpainted putty patches if skipped", "Less texture depth than cladding"],
    recommendedUsage: "Main walls, compound walls and parapets where you want a clean, classic finish at a reasonable cost.",
    swatchColors: ["#F5EFE6", "#EFE3C8", "#9CAF88"],
    sortOrder: 1,
  },
  {
    slug: "weather-shield-emulsion",
    name: "Weather-Resistant Exterior Emulsion",
    category: "PAINT",
    description: "Silicone-enhanced water-repellent emulsion — rain beads off the film. Budget-friendly option for large wall areas.",
    finish: "Soft Sheen",
    unit: "L",
    coverage: 140,
    coverageNote: "≈ 140 sq.ft per litre for 2 coats",
    wastagePercent: 5,
    materialRate: 240,
    laborRate: 10,
    laborBasis: "per_sqft",
    durabilityRating: 3,
    maintenanceRating: 2,
    suitableSurfaces: ["WALL", "PARAPET"],
    colorOptions: PAINT_COLORS,
    advantages: ["Cheapest per sq.ft coverage", "Good water beading in heavy rain", "Fungus and algae resistant additives"],
    limitations: ["6-8 year repainting cycle", "Sheen shows surface imperfections", "Limited deep-shade options"],
    recommendedUsage: "Large facades and rental properties where budget matters more than premium finish.",
    swatchColors: ["#EFE3C8", "#B8C4C9", "#C36B4A"],
    sortOrder: 2,
  },
  {
    slug: "textured-exterior-paint",
    name: "Textured Exterior Paint Finish",
    category: "PAINT",
    description: "Heavy-bodied acrylic paint applied with a roller/trowel for a stucco-like pattern. Adds visual depth to feature walls.",
    finish: "Rolled Texture",
    unit: "L",
    coverage: 90,
    coverageNote: "≈ 90 sq.ft per litre for 2 textured coats",
    wastagePercent: 8,
    materialRate: 420,
    laborRate: 22,
    laborBasis: "per_sqft",
    durabilityRating: 4,
    maintenanceRating: 3,
    suitableSurfaces: ["WALL", "PARAPET"],
    colorOptions: PAINT_COLORS,
    advantages: ["Hides minor plaster cracks and waviness", "Rich architectural look", "Very tough, scrub-resistant film"],
    limitations: ["Harder to touch up invisibly", "Traps dust in deep textures", "Needs skilled applicators"],
    recommendedUsage: "Feature strips, entrance walls and parapet bands that benefit from shadow and depth.",
    swatchColors: ["#C36B4A", "#4A4E51", "#9CAF88"],
    sortOrder: 3,
  },
  // ---------- STONE CLADDING ----------
  {
    slug: "granite-stone-cladding",
    name: "Natural Granite Stone Cladding",
    category: "STONE_CLADDING",
    description: "Split-face natural granite strips on mesh backing. Timeless, premium and virtually indestructible in Indian weather.",
    finish: "Split Face",
    unit: "box",
    coverage: 11,
    coverageNote: "≈ 11 sq.ft per box (600×450mm mesh sheets)",
    wastagePercent: 10,
    materialRate: 1980,
    laborRate: 45,
    laborBasis: "per_sqft",
    durabilityRating: 5,
    maintenanceRating: 1,
    suitableSurfaces: ["WALL", "PILLAR", "GATE"],
    colorOptions: [
      { name: "Jet Black", hex: "#2B2B2B" },
      { name: "Silver Grey", hex: "#8E959B" },
      { name: "Sunset Rust", hex: "#A85C32" },
      { name: "Kota Beige", hex: "#C9B99A" },
    ],
    advantages: ["Lifetime durability", "Zero fading even in harsh sun", "Great acoustic and thermal mass", "High resale value"],
    limitations: ["Heavier — may need mechanical fixing above 10 ft", "Premium price", "Cold/industrial look if overused"],
    recommendedUsage: "Pillar bases, entrance walls and gate columns where you want a solid, anchored feel.",
    swatchColors: ["#2B2B2B", "#8E959B", "#A85C32"],
    sortOrder: 4,
  },
  {
    slug: "ledge-stone-panels",
    name: "Cultured Ledge Stone Panels",
    category: "STONE_CLADDING",
    description: "Manufactured quartz ledge stone in interlocking Z-panels — the staggered 'mountain ledge' look without natural stone weight.",
    finish: "Natural Ledge",
    unit: "box",
    coverage: 8,
    coverageNote: "≈ 8 sq.ft per box (interlocking panels)",
    wastagePercent: 10,
    materialRate: 1360,
    laborRate: 40,
    laborBasis: "per_sqft",
    durabilityRating: 4,
    maintenanceRating: 2,
    suitableSurfaces: ["WALL", "PILLAR"],
    colorOptions: [
      { name: "Autumn Blend", hex: "#B07B4F" },
      { name: "Ivory Ledge", hex: "#D9CDB4" },
      { name: "Charcoal Ledge", hex: "#4F4F4F" },
      { name: "River Grey", hex: "#9AA3A8" },
    ],
    advantages: ["Lighter than natural stone", "Interlocking panels = faster install", "Warm, organic character"],
    limitations: ["Color batches can vary slightly", "Sealer recommended every 4-5 years", "Not for waterlogged plinth areas"],
    recommendedUsage: "Accent walls around the entrance and pillar faces paired with flat paint surfaces.",
    swatchColors: ["#B07B4F", "#D9CDB4", "#9AA3A8"],
    sortOrder: 5,
  },
  {
    slug: "marble-veneer-cladding",
    name: "Italian Marble Stone Veneer",
    category: "STONE_CLADDING",
    description: "Thin-cut Italian marble veneer sheets with natural veining. Luxury statement cladding for focal walls.",
    finish: "Polished",
    unit: "box",
    coverage: 10,
    coverageNote: "≈ 10 sq.ft per box (thin veneer sheets)",
    wastagePercent: 12,
    materialRate: 3200,
    laborRate: 60,
    laborBasis: "per_sqft",
    durabilityRating: 4,
    maintenanceRating: 3,
    suitableSurfaces: ["WALL", "PILLAR"],
    colorOptions: [
      { name: "Statuario White", hex: "#EDEAE4" },
      { name: "Botticino Beige", hex: "#D6C3A5" },
      { name: "Nero Marquina", hex: "#26262A" },
    ],
    advantages: ["Genuine marble veining", "Premium property value uplift", "Sealed surface resists stains"],
    limitations: ["Expensive", "Vein matching needs planning", "Can etch with harsh acids"],
    recommendedUsage: "Grand entrance wall or name-plate feature where luxury is the priority.",
    swatchColors: ["#EDEAE4", "#D6C3A5", "#26262A"],
    sortOrder: 6,
  },
  // ---------- TILES ----------
  {
    slug: "matte-ceramic-wall-tiles",
    name: "Matte Ceramic Wall Tiles (600×300)",
    category: "TILES",
    description: "Rectified matte ceramic tiles — the standard elevation tile across Indian homes. Grout lines stay cleaner with matte finishes.",
    finish: "Matte Rectified",
    unit: "box",
    coverage: 15.5,
    coverageNote: "≈ 15.5 sq.ft per box (8 pieces of 600×300mm)",
    wastagePercent: 10,
    materialRate: 720,
    laborRate: 25,
    laborBasis: "per_sqft",
    durabilityRating: 4,
    maintenanceRating: 2,
    suitableSurfaces: ["WALL", "GATE"],
    colorOptions: [
      { name: "Sandy Beige", hex: "#D8C8AC" },
      { name: "Cool Grey", hex: "#A9B0B4" },
      { name: "Coffee Brown", hex: "#6B4E3B" },
      { name: "Off White", hex: "#EFEBE3" },
    ],
    advantages: ["Best cost per sq.ft after paint", "Waterproof and washable", "Huge design variety"],
    limitations: ["Grout needs periodic cleaning", "Tile joints visible", "De-laminates if plinth seepage is unaddressed"],
    recommendedUsage: "Plinth level, staircase walls and service-side elevations.",
    swatchColors: ["#D8C8AC", "#A9B0B4", "#6B4E3B"],
    sortOrder: 7,
  },
  {
    slug: "vitrified-cladding-tiles",
    name: "Vitrified Elevation Tiles (Glossy)",
    category: "TILES",
    description: "Double-charge vitrified tiles with mirror polish — reflect light and make compact facades feel larger.",
    finish: "Glossy",
    unit: "box",
    coverage: 15.5,
    coverageNote: "≈ 15.5 sq.ft per box (600×600mm cut-to-size)",
    wastagePercent: 10,
    materialRate: 980,
    laborRate: 25,
    laborBasis: "per_sqft",
    durabilityRating: 4,
    maintenanceRating: 2,
    suitableSurfaces: ["WALL", "PILLAR"],
    colorOptions: [
      { name: "Ivory Gloss", hex: "#EFE7D6" },
      { name: "Grey Onyx", hex: "#8F979C" },
      { name: "Beige Marino", hex: "#D2BFA0" },
    ],
    advantages: ["Near-zero water absorption", "Glossy premium appearance", "Stain resistant"],
    limitations: ["Shows dirt splashes more than matte", "Glare in direct afternoon sun", "Slippery when wet on ledges"],
    recommendedUsage: "Front elevation bands and pillar wraps on modern-style houses.",
    swatchColors: ["#EFE7D6", "#8F979C", "#D2BFA0"],
    sortOrder: 8,
  },
  {
    slug: "porcelain-slab-cladding",
    name: "Large-Format Porcelain Slabs",
    category: "TILES",
    description: "900×1800mm porcelain slabs with stone-look prints. Minimal grout = seamless modern facades.",
    finish: "Silk Matte",
    unit: "box",
    coverage: 21.5,
    coverageNote: "≈ 21.5 sq.ft per box (large format slabs)",
    wastagePercent: 12,
    materialRate: 2450,
    laborRate: 35,
    laborBasis: "per_sqft",
    durabilityRating: 5,
    maintenanceRating: 1,
    suitableSurfaces: ["WALL", "PILLAR"],
    colorOptions: [
      { name: "Travertine", hex: "#DCCBB0" },
      { name: "Pietra Grey", hex: "#6E7275" },
      { name: "Calacatta", hex: "#E9E6DE" },
    ],
    advantages: ["Seamless look with minimal joints", "Very high breakage resistance", "UV-stable prints"],
    limitations: ["Needs clipping/ mechanical fixing system", "Higher wastage on cuts", "Specialized installers required"],
    recommendedUsage: "Full modern facades and large wall spans where a seamless stone look is desired.",
    swatchColors: ["#DCCBB0", "#6E7275", "#E9E6DE"],
    sortOrder: 9,
  },
  // ---------- TEXTURE ----------
  {
    slug: "acrylic-spatula-texture",
    name: "Acrylic Spatula Texture Finish",
    category: "TEXTURE",
    description: "Trowel-applied acrylic paste finished in horizontal/vertical sweeps — the modern 'flake' texture seen on builder facades.",
    finish: "Spatula Flake",
    unit: "kg",
    coverage: 22,
    coverageNote: "≈ 22 sq.ft per kg at 1.5-2 mm thickness",
    wastagePercent: 8,
    materialRate: 145,
    laborRate: 18,
    laborBasis: "per_sqft",
    durabilityRating: 4,
    maintenanceRating: 2,
    suitableSurfaces: ["WALL", "PARAPET", "PILLAR"],
    colorOptions: [
      { name: "Antique White", hex: "#E8DFCE" },
      { name: "Burnt Sienna", hex: "#9C4F2E" },
      { name: "Olive Dune", hex: "#8A8563" },
      { name: "Graphite", hex: "#4E5254" },
    ],
    advantages: ["No tiles or stone — applied like paint", "Hides wall undulations", "Unlimited custom shades"],
    limitations: ["Application skill decides final look", "Recoat needed every 7-8 years", "Deep textures collect dust"],
    recommendedUsage: "Parapet bands, pillar shafts and wall strips pairing beautifully with flat emulsion walls.",
    swatchColors: ["#E8DFCE", "#9C4F2E", "#8A8563"],
    sortOrder: 10,
  },
  {
    slug: "spray-grit-texture",
    name: "Spray Grit Texture Finish",
    category: "TEXTURE",
    description: "Hopper-gun sprayed grit finish producing a fine stippled surface. Fast to apply over large areas.",
    finish: "Fine Grit",
    unit: "kg",
    coverage: 18,
    coverageNote: "≈ 18 sq.ft per kg",
    wastagePercent: 10,
    materialRate: 160,
    laborRate: 20,
    laborBasis: "per_sqft",
    durabilityRating: 3,
    maintenanceRating: 3,
    suitableSurfaces: ["WALL", "PARAPET"],
    colorOptions: [
      { name: "Sandstone", hex: "#D6C4A0" },
      { name: "Slate Blue", hex: "#6C7A89" },
      { name: "Mocha", hex: "#7B5E48" },
    ],
    advantages: ["Fastest textured application", "Uniform machine finish", "Good for compound walls"],
    limitations: ["Overspray needs masking", "Coarser to touch", "Harder to clean than flat paint"],
    recommendedUsage: "Compound walls, side and rear elevations where speed and durability matter.",
    swatchColors: ["#D6C4A0", "#6C7A89", "#7B5E48"],
    sortOrder: 11,
  },
  {
    slug: "rustic-plaster-finish",
    name: "Rustic Plaster Finish",
    category: "TEXTURE",
    description: "Cementitious polymer-modified plaster giving an earthy, hand-troweled Mediterranean feel.",
    finish: "Rustic Trowel",
    unit: "kg",
    coverage: 16,
    coverageNote: "≈ 16 sq.ft per kg",
    wastagePercent: 8,
    materialRate: 130,
    laborRate: 22,
    laborBasis: "per_sqft",
    durabilityRating: 4,
    maintenanceRating: 3,
    suitableSurfaces: ["WALL", "PARAPET"],
    colorOptions: [
      { name: "Chalk Clay", hex: "#DAD2C2" },
      { name: "Canyon Rose", hex: "#B98A76" },
      { name: "Moss Stone", hex: "#7D8577" },
    ],
    advantages: ["Very natural, matte look", "Breathable — good for old lime plaster", "Economical per sq.ft"],
    limitations: ["Not ideal for heavy rain-exposed faces without sealer", "Hand-finish variability", "Softer than tile/stone"],
    recommendedUsage: "Villa-style accent walls, sit-out areas and garden-facing elevations.",
    swatchColors: ["#DAD2C2", "#B98A76", "#7D8577"],
    sortOrder: 12,
  },
  // ---------- GLASS RAILING ----------
  {
    slug: "frameless-glass-railing",
    name: "Frameless Toughened Glass Railing (10mm)",
    category: "GLASS_RAILING",
    description: "10mm clear toughened glass with polished edges, fixed via spider pins or bottom U-channel. The invisible railing.",
    finish: "Clear Toughened",
    unit: "r.ft",
    coverage: null,
    coverageNote: "Priced per running foot of railing",
    wastagePercent: 5,
    materialRate: 1150,
    laborRate: 250,
    laborBasis: "per_rft",
    durabilityRating: 5,
    maintenanceRating: 2,
    suitableSurfaces: ["BALCONY", "PARAPET"],
    colorOptions: [
      { name: "Clear", hex: "#DCE8EC" },
      { name: "Frosted", hex: "#E8EEF0" },
      { name: "Tinted Bronze", hex: "#C4A57B" },
    ],
    advantages: ["Uninterrupted views", "Doesn't block light", "Premium contemporary look", "Tempered safety glass"],
    limitations: ["Needs periodic cleaning (hard water marks)", "Higher upfront cost", "Hardware quality matters — insist on SS-316"],
    recommendedUsage: "Balconies and terraces where you want safety without blocking the view.",
    swatchColors: ["#DCE8EC", "#E8EEF0", "#C4A57B"],
    sortOrder: 13,
  },
  {
    slug: "glass-railing-ss-handrail",
    name: "Toughened Glass Railing + SS Handrail",
    category: "GLASS_RAILING",
    description: "12mm toughened glass panels with a round SS-304/316 handrail on top — structural elegance with a warm grip.",
    finish: "Glass + Brushed SS",
    unit: "r.ft",
    coverage: null,
    coverageNote: "Priced per running foot of railing",
    wastagePercent: 5,
    materialRate: 1400,
    laborRate: 280,
    laborBasis: "per_rft",
    durabilityRating: 5,
    maintenanceRating: 2,
    suitableSurfaces: ["BALCONY", "PARAPET"],
    colorOptions: [
      { name: "Clear + SS", hex: "#D8E4E8" },
      { name: "Frosted + SS", hex: "#E6ECEE" },
    ],
    advantages: ["Sturdy top rail for grip", "Easier to lean on", "Very low maintenance"],
    limitations: ["Costs more than frameless", "SS finish can dull near coastlines without 316 grade", "Rail joints must be welded well"],
    recommendedUsage: "Family balconies used by children and elders — safety plus visibility.",
    swatchColors: ["#D8E4E8", "#E6ECEE"],
    sortOrder: 14,
  },
  // ---------- METAL RAILING ----------
  {
    slug: "ms-powder-coated-railing",
    name: "MS Powder-Coated Railing",
    category: "METAL_RAILING",
    description: "Mild-steel verticals with powder-coated finish — the dependable, economical balcony and gate railing.",
    finish: "Powder Coated",
    unit: "r.ft",
    coverage: null,
    coverageNote: "Priced per running foot of railing",
    wastagePercent: 5,
    materialRate: 650,
    laborRate: 150,
    laborBasis: "per_rft",
    durabilityRating: 3,
    maintenanceRating: 4,
    suitableSurfaces: ["BALCONY", "GATE"],
    colorOptions: [
      { name: "Matte Black", hex: "#2E2E30" },
      { name: "Antique Brown", hex: "#5B4232" },
      { name: "Signal White", hex: "#EDEDEA" },
    ],
    advantages: ["Budget-friendly", "Any shape/scroll design possible", "Fast fabrication"],
    limitations: ["Rusts if coating is scratched — annual inspection needed", "Repainting every 3-4 years", "Blocks views"],
    recommendedUsage: "Side balconies, utility areas and main gates on a budget.",
    swatchColors: ["#2E2E30", "#5B4232", "#EDEDEA"],
    sortOrder: 15,
  },
  {
    slug: "ss304-steel-railing",
    name: "SS-304 Stainless Steel Railing",
    category: "METAL_RAILING",
    description: "Mirror/satin-finish SS-304 railing with slim verticals — corrosion-resistant and virtually maintenance-free.",
    finish: "Satin SS",
    unit: "r.ft",
    coverage: null,
    coverageNote: "Priced per running foot of railing",
    wastagePercent: 5,
    materialRate: 950,
    laborRate: 180,
    laborBasis: "per_rft",
    durabilityRating: 5,
    maintenanceRating: 1,
    suitableSurfaces: ["BALCONY", "GATE"],
    colorOptions: [
      { name: "Satin Steel", hex: "#B9C0C4" },
      { name: "Mirror Gold Tint", hex: "#C9B37E" },
    ],
    advantages: ["Zero painting, ever", "Doesn't rust in normal climate", "Slim modern profiles"],
    limitations: ["Pitting possible within 1 km of the sea (use SS-316 there)", "Fingerprints on mirror finish", "Costlier than MS"],
    recommendedUsage: "Front balconies and porches where a sleek, permanent railing is wanted.",
    swatchColors: ["#B9C0C4", "#C9B37E"],
    sortOrder: 16,
  },
  {
    slug: "wrought-iron-designer-railing",
    name: "Wrought Iron Designer Railing",
    category: "METAL_RAILING",
    description: "Hand-forged wrought iron scrolls and leaves — classic old-world charm for gates and balcony fronts.",
    finish: "Epoxy Painted",
    unit: "r.ft",
    coverage: null,
    coverageNote: "Priced per running foot of railing",
    wastagePercent: 5,
    materialRate: 750,
    laborRate: 200,
    laborBasis: "per_rft",
    durabilityRating: 4,
    maintenanceRating: 3,
    suitableSurfaces: ["GATE", "BALCONY"],
    colorOptions: [
      { name: "Antique Black", hex: "#2F2F33" },
      { name: "Bronze Patina", hex: "#6E5A3E" },
      { name: "Verdigris", hex: "#5E7A6A" },
    ],
    advantages: ["Unique handcrafted designs", "Strong and repairable", "Timeless curb appeal"],
    limitations: ["Heavier than modular rails", "Needs repainting cycle", "Design cost is skilled-labor driven"],
    recommendedUsage: "Main gates, porch arches and heritage-style facades.",
    swatchColors: ["#2F2F33", "#6E5A3E", "#5E7A6A"],
    sortOrder: 17,
  },
  // ---------- PANELS ----------
  {
    slug: "acp-composite-panels",
    name: "Aluminium Composite Panels (ACP)",
    category: "PANELS",
    description: "4mm ACP sheets (PVDF coating) on aluminium sub-frame — the default modern facade cladding for name-boards and bands.",
    finish: "PVDF Matte",
    unit: "piece",
    coverage: 32,
    coverageNote: "≈ 32 sq.ft per 8ft×4ft sheet",
    wastagePercent: 10,
    materialRate: 2400,
    laborRate: 30,
    laborBasis: "per_sqft",
    durabilityRating: 4,
    maintenanceRating: 2,
    suitableSurfaces: ["WALL", "PARAPET", "GATE"],
    colorOptions: [
      { name: "Champagne Metallic", hex: "#C7B37A" },
      { name: "Pearl White", hex: "#EDEDE8" },
      { name: "Carbon Black", hex: "#35373A" },
      { name: "Titan Silver", hex: "#AEB4B8" },
    ],
    advantages: ["Crisp straight-edge modern look", "Lightweight — no structural load", "Fire-rated cores available"],
    limitations: ["Panel joints need skilled detailing", "Dents from sharp impacts", "Cheaper non-PVDF variants fade"],
    recommendedUsage: "Fascia bands, name-plate boxes and modern elevation strips.",
    swatchColors: ["#C7B37A", "#EDEDE8", "#35373A"],
    sortOrder: 18,
  },
  {
    slug: "wpc-fluted-panels",
    name: "WPC Fluted Wall Panels",
    category: "PANELS",
    description: "Wood-plastic composite fluted slats — warm linear rhythm that weathers outdoor conditions without varnishing.",
    finish: "Fluted Matte",
    unit: "piece",
    coverage: 8,
    coverageNote: "≈ 8 sq.ft per fluted plank set",
    wastagePercent: 8,
    materialRate: 850,
    laborRate: 25,
    laborBasis: "per_sqft",
    durabilityRating: 4,
    maintenanceRating: 2,
    suitableSurfaces: ["WALL", "PILLAR", "GATE"],
    colorOptions: [
      { name: "Teak Wood", hex: "#9A6A3F" },
      { name: "Walnut", hex: "#6E4A30" },
      { name: "Charcoal Oak", hex: "#4B423A" },
    ],
    advantages: ["Real wood look without termites", "Water and warp resistant", "Concealed screw fixing"],
    limitations: ["UV can lighten dark shades over years", "Expansion gaps must be designed", "Not load bearing"],
    recommendedUsage: "Entrance pillars and porch walls seeking a warm, biophilic accent.",
    swatchColors: ["#9A6A3F", "#6E4A30", "#4B423A"],
    sortOrder: 19,
  },
  {
    slug: "hpl-exterior-panels",
    name: "HPL Exterior Cladding Panels",
    category: "PANELS",
    description: "High-pressure laminate panels with weather-protective overlay — solid colors and timber looks with panelized precision.",
    finish: "HPL Satin",
    unit: "piece",
    coverage: 32,
    coverageNote: "≈ 32 sq.ft per 8ft×4ft panel",
    wastagePercent: 10,
    materialRate: 2900,
    laborRate: 32,
    laborBasis: "per_sqft",
    durabilityRating: 4,
    maintenanceRating: 1,
    suitableSurfaces: ["WALL", "GATE"],
    colorOptions: [
      { name: "Pure White", hex: "#F0EFEA" },
      { name: "Graphite Oak", hex: "#55524B" },
      { name: "Olive Ash", hex: "#7C7E62" },
    ],
    advantages: ["Extremely color-stable outdoors", "Scratch and graffiti resistant", "Rain-screen systems available"],
    limitations: ["Premium pricing", "Visible panel joints by design", "Needs ventilated sub-frame"],
    recommendedUsage: "Full wall panelized facades and gate surrounds with a crisp modern grid.",
    swatchColors: ["#F0EFEA", "#55524B", "#7C7E62"],
    sortOrder: 20,
  },
];

async function seedMaterials() {
  let count = 0;
  for (const m of MATERIALS) {
    await db.material.upsert({
      where: { slug: m.slug },
      update: {
        name: m.name,
        category: m.category,
        description: m.description,
        finish: m.finish,
        unit: m.unit,
        coverage: m.coverage,
        coverageNote: m.coverageNote,
        wastagePercent: m.wastagePercent,
        materialRate: m.materialRate,
        laborRate: m.laborRate,
        laborBasis: m.laborBasis,
        durabilityRating: m.durabilityRating,
        maintenanceRating: m.maintenanceRating,
        suitableSurfaces: JSON.stringify(m.suitableSurfaces),
        colorOptions: JSON.stringify(m.colorOptions),
        advantages: JSON.stringify(m.advantages),
        limitations: JSON.stringify(m.limitations),
        recommendedUsage: m.recommendedUsage,
        swatchColors: JSON.stringify(m.swatchColors),
        isActive: true,
        sortOrder: m.sortOrder,
      },
      create: {
        slug: m.slug,
        name: m.name,
        category: m.category,
        description: m.description,
        finish: m.finish,
        unit: m.unit,
        coverage: m.coverage,
        coverageNote: m.coverageNote,
        wastagePercent: m.wastagePercent,
        materialRate: m.materialRate,
        laborRate: m.laborRate,
        laborBasis: m.laborBasis,
        durabilityRating: m.durabilityRating,
        maintenanceRating: m.maintenanceRating,
        suitableSurfaces: JSON.stringify(m.suitableSurfaces),
        colorOptions: JSON.stringify(m.colorOptions),
        advantages: JSON.stringify(m.advantages),
        limitations: JSON.stringify(m.limitations),
        recommendedUsage: m.recommendedUsage,
        swatchColors: JSON.stringify(m.swatchColors),
        sortOrder: m.sortOrder,
      },
    });
    count++;
  }
  log(`materials: ${count} seeded`);
}

async function seedDemoProject() {
  const DEMO_EMAIL = "demo@renovateai.app";
  // idempotent: skip if demo project already exists
  const existingUser = await db.user.findUnique({ where: { email: DEMO_EMAIL } });
  if (existingUser) {
    const existingProject = await db.project.findFirst({ where: { userId: existingUser.id, name: "Modern Villa Renovation" } });
    if (existingProject && existingProject.deletedAt === null) {
      log("demo project already exists — skipping demo seeding");
      return;
    }
  }

  const demoUser =
    existingUser ??
    (await db.user.create({
      data: {
        email: DEMO_EMAIL,
        name: "Demo Homeowner",
        passwordHash: hashPassword("demo1234"),
        isDemo: true,
      },
    }));
  log(`demo user: ${demoUser.email}`);

  // ---- project + image ----
  const project = await db.project.create({
    data: {
      userId: demoUser.id,
      name: "Modern Villa Renovation",
      description:
        "Two-storey independent house. Goals: repaint the facade in a warm neutral, natural stone accents on pillars, frameless glass railing for the balcony.",
      status: "UPLOADED",
    },
  });

  const imageBuf = await readFile("storage/seed/sample-house.jpg");
  const key = `projects/${project.id}/original_seed.jpg`;
  await storage.put(key, imageBuf, "image/jpeg");
  const meta = await sharp(imageBuf).metadata();
  const image = await db.projectImage.create({
    data: {
      projectId: project.id,
      kind: "ORIGINAL",
      storageKey: key,
      mimeType: "image/jpeg",
      width: meta.width ?? 1672,
      height: meta.height ?? 941,
      sizeBytes: imageBuf.length,
    },
  });
  log(`sample image stored (${meta.width}x${meta.height})`);

  // ---- quality analysis (real pipeline) ----
  const report = await analyzeImageQuality(imageBuf, "image/jpeg");
  await db.analysisResult.create({
    data: {
      projectId: project.id,
      imageId: image.id,
      usable: report.usable,
      overallVerdict: report.verdict,
      qualityReport: JSON.stringify({ checks: report.checks, stats: report.stats }),
      detector: report.detector,
    },
  });
  await db.project.update({ where: { id: project.id }, data: { status: "ANALYZED" } });
  log(`quality analysis: usable=${report.usable}`);

  // ---- segmentation (real pipeline) ----
  const vlmBuf = await sharp(imageBuf).resize(1024, 1024, { fit: "inside" }).jpeg({ quality: 82 }).toBuffer();
  const dataUrl = `data:image/jpeg;base64,${vlmBuf.toString("base64")}`;
  const detection = await detectRegions(dataUrl);

  const regionIds: { id: string; type: string; label: string }[] = [];
  let order = 0;
  for (const r of detection.regions) {
    const created = await db.detectedRegion.create({
      data: {
        projectId: project.id,
        imageId: image.id,
        type: r.type,
        label: r.label,
        polygon: JSON.stringify(r.polygon),
        confidence: r.confidence,
        areaRatio: polygonArea(r.polygon),
        accepted: true,
        source: r.source,
        sortOrder: order++,
      },
    });
    regionIds.push({ id: created.id, type: created.type, label: created.label });
  }
  log(`segmentation (${detection.detector}): ${regionIds.length} regions`);

  // ---- Design A: assign materials ----
  const paint = await db.material.findUnique({ where: { slug: "premium-exterior-acrylic" } });
  const stone = await db.material.findUnique({ where: { slug: "ledge-stone-panels" } });
  const glass = await db.material.findUnique({ where: { slug: "frameless-glass-railing" } });
  const texture = await db.material.findUnique({ where: { slug: "acrylic-spatula-texture" } });

  const design = await db.design.create({
    data: { projectId: project.id, name: "Design A — Warm Modern", styleTag: "Modern", status: "READY", isPreferred: true, version: 1 },
  });

  // assign materials to ALL regions of each type (walls painted, balcony glass,
  // pillars stone, parapet texture — windows/door/roof left unassigned as openings)
  const wallRegions = regionIds.filter((r) => r.type === "WALL");
  const assignmentPlan: Array<{ regionId: string; materialId: string; color: { name: string; hex: string } }> = [];
  wallRegions.forEach((r, i) => {
    assignmentPlan.push({
      regionId: r.id,
      materialId: paint!.id,
      color: i === 0 ? { name: "Warm White", hex: "#F5EFE6" } : { name: "Sage Green", hex: "#9CAF88" },
    });
  });
  for (const r of regionIds.filter((x) => x.type === "PILLAR")) {
    assignmentPlan.push({ regionId: r.id, materialId: stone!.id, color: { name: "Autumn Blend", hex: "#B07B4F" } });
  }
  for (const r of regionIds.filter((x) => x.type === "BALCONY")) {
    assignmentPlan.push({ regionId: r.id, materialId: glass!.id, color: { name: "Clear", hex: "#DCE8EC" } });
  }
  for (const r of regionIds.filter((x) => x.type === "PARAPET")) {
    assignmentPlan.push({ regionId: r.id, materialId: texture!.id, color: { name: "Antique White", hex: "#E8DFCE" } });
  }

  for (const plan of assignmentPlan) {
    await db.designRegionAssignment.create({
      data: {
        designId: design.id,
        regionId: plan.regionId,
        materialId: plan.materialId,
        colorChoice: plan.color.hex,
        colorName: plan.color.name,
        finishChoice: null,
      },
    });
  }
  const assignmentCount = await db.designRegionAssignment.count({ where: { designId: design.id } });
  log(`Design A: ${assignmentCount} assignments`);

  // ---- visualization (real AI generation) ----
  try {
    const assignments = await db.designRegionAssignment.findMany({
      where: { designId: design.id },
      include: { region: true, material: true },
    });
    const viz = await generateVisualization({
      originalBuffer: imageBuf,
      mimeType: "image/jpeg",
      input: {
        designName: design.name,
        assignments: assignments.map((a) => ({
          regionLabel: a.region.label,
          regionType: a.region.type,
          materialName: a.material.name,
          materialCategory: a.material.category,
          colorName: a.colorName,
          finish: a.finishChoice,
        })),
      },
      width: meta.width ?? 1672,
      height: meta.height ?? 941,
    });

    const genKey = `projects/${project.id}/design_${design.id}_v1_seed.png`;
    await storage.put(genKey, viz.imageBuffer, "image/png");
    const genMeta = await sharp(viz.imageBuffer).metadata();
    const genImage = await db.projectImage.create({
      data: {
        projectId: project.id,
        kind: "GENERATED",
        storageKey: genKey,
        mimeType: "image/png",
        width: genMeta.width ?? null,
        height: genMeta.height ?? null,
        sizeBytes: viz.imageBuffer.length,
        designId: design.id,
        versionLabel: "v1",
      },
    });
    const snapshot = JSON.stringify(
      assignments.map((a) => ({
        regionId: a.regionId,
        materialId: a.materialId,
        colorChoice: a.colorChoice,
        colorName: a.colorName,
        finishChoice: a.finishChoice,
      }))
    );
    await db.designVersion.create({
      data: { designId: design.id, version: 1, snapshot, imageId: genImage.id, note: "Seed generation" },
    });
    await db.design.update({ where: { id: design.id }, data: { status: "GENERATED", promptText: viz.promptUsed, version: 2 } });
    log("visualization generated");
  } catch (err) {
    log(`visualization failed (non-fatal): ${err instanceof Error ? err.message : err}`);
    await db.design.update({ where: { id: design.id }, data: { status: "READY" } });
  }

  // ---- estimate (real pipeline) ----
  try {
    const result = await calculateAndPersistEstimate(design.id);
    log(`estimate: ₹${result.estimate.grandTotal.toLocaleString("en-IN")}`);
  } catch (err) {
    log(`estimate failed (non-fatal): ${err instanceof Error ? err.message : err}`);
  }

  log("demo project seeded");
}

async function main() {
  await seedMaterials();
  if (process.env.SKIP_DEMO !== "1") {
    await seedDemoProject();
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("[seed] FAILED:", err);
    process.exit(1);
  });
