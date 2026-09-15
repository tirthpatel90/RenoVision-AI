// Shared DTO types between the API and the frontend.

export type QualityCheckStatus = "pass" | "warn" | "fail";

export interface QualityCheck {
  id: string;
  label: string;
  status: QualityCheckStatus;
  detail: string;
  score?: number;
}

export interface AnalysisDTO {
  id: string;
  usable: boolean;
  overallVerdict: string;
  qualityReport: { checks: QualityCheck[]; stats?: { width: number; height: number; brightness: number; contrast: number; sharpness: number } };
  detector: string;
  createdAt: string;
}

export interface ImageDTO {
  id: string;
  projectId: string;
  kind: string;
  url: string;
  mimeType: string;
  width: number | null;
  height: number | null;
  sizeBytes: number;
  designId: string | null;
  versionLabel: string | null;
  createdAt: string;
}

export interface RegionDTO {
  id: string;
  projectId: string;
  type: string;
  label: string;
  polygon: Array<{ x: number; y: number }>;
  confidence: number;
  areaRatio: number;
  accepted: boolean;
  source: string;
  sortOrder: number;
}

export interface ColorOption {
  name: string;
  hex: string;
}

export interface MaterialDTO {
  id: string;
  slug: string;
  name: string;
  category: string;
  description: string;
  finish: string;
  unit: string;
  coverage: number | null;
  coverageNote: string | null;
  wastagePercent: number;
  materialRate: number;
  laborRate: number;
  laborBasis: string;
  durabilityRating: number;
  maintenanceRating: number;
  suitableSurfaces: string[];
  colorOptions: ColorOption[];
  advantages: string[];
  limitations: string[];
  recommendedUsage: string;
  swatchColors: string[];
}

export interface AssignmentDTO {
  id: string;
  regionId: string;
  materialId: string;
  regionLabel: string;
  regionType: string;
  colorChoice: string | null;
  colorName: string | null;
  finishChoice: string | null;
  customMaterialRate: number | null;
  customLaborRate: number | null;
  customWastagePercent: number | null;
  material: {
    id: string;
    name: string;
    category: string;
    unit: string;
    coverage: number | null;
    wastagePercent: number;
    materialRate: number;
    laborRate: number;
    laborBasis: string;
    swatchColors: string[];
  };
}

export interface DesignVersionDTO {
  id: string;
  version: number;
  imageId: string | null;
  createdAt: string;
  note: string | null;
}

export interface EstimateItemDTO {
  id: string;
  regionId: string;
  materialId: string;
  regionLabel: string;
  regionType: string;
  materialName: string;
  materialCategory: string;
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
  notes: string | null;
}

export interface EstimateDTO {
  id: string;
  designId: string;
  totalMaterialCost: number;
  totalLaborCost: number;
  grandTotal: number;
  lowEstimate: number;
  highEstimate: number;
  totalArea: number;
  assumptions: string[];
  createdAt: string;
  items: EstimateItemDTO[];
}

export interface DesignDTO {
  id: string;
  projectId: string;
  name: string;
  description: string | null;
  styleTag: string | null;
  status: string;
  isPreferred: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
  assignments: AssignmentDTO[];
  versions: DesignVersionDTO[];
  generatedImage: ImageDTO | null;
  estimate: {
    id: string;
    grandTotal: number;
    totalMaterialCost: number;
    totalLaborCost: number;
    lowEstimate: number;
    highEstimate: number;
    totalArea: number;
  } | null;
  reportId: string | null;
}

export interface ProjectSummaryDTO {
  id: string;
  name: string;
  description: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
  thumbnailUrl: string | null;
  hasGenerated: boolean;
  designCount: number;
  estimatedCost: number | null;
  preferredDesignId: string | null;
  preferredDesignName: string | null;
}

export interface MeasurementRegionDTO {
  regionId: string;
  label: string;
  type: string;
  areaSqft: number;
  lengthFt?: number;
  confidence: string;
  note?: string;
}

export interface MeasurementsDTO {
  scale: { ftPerPxX: number; ftPerPxY: number } | null;
  referenceUsed: { type: string; label: string; widthFt?: number; heightFt?: number; auto: boolean } | null;
  confidence: string;
  assumptions: string[];
  regions: MeasurementRegionDTO[];
  wall: { gross: number; openings: number; net: number; confidence: string };
  totals: {
    wallNet: number;
    balcony: number;
    pillar: number;
    parapet: number;
    gate: number;
    roofEdge: number;
    windowArea: number;
    doorArea: number;
  };
}

export interface ProjectDetailDTO {
  project: {
    id: string;
    name: string;
    description: string | null;
    status: string;
    createdAt: string;
    updatedAt: string;
  };
  images: ImageDTO[];
  generatedImages: ImageDTO[];
  regions: RegionDTO[];
  analysis: AnalysisDTO | null;
  designs: DesignDTO[];
  measurementProfile: {
    id: string;
    referenceType: string;
    refRegionId: string | null;
    refWidthFt: number | null;
    refHeightFt: number | null;
    confidence: string;
  } | null;
}

export interface JobDTO {
  id: string;
  type: string;
  designId: string | null;
  projectId: string;
  status: "QUEUED" | "PROCESSING" | "COMPLETED" | "FAILED";
  progress: number;
  stepLabel: string | null;
  steps: Array<{ label: string; status: string }>;
  error: string | null;
  result: unknown;
  createdAt: string;
  updatedAt: string;
}

export interface AuthUserDTO {
  id: string;
  email: string;
  name: string | null;
  isDemo: boolean;
}
