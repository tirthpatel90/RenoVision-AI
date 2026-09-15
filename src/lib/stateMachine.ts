// Project + design state machines. Prevents invalid state transitions
// server-side; the UI mirrors these rules.

export type ProjectStatus =
  | "DRAFT"
  | "UPLOADED"
  | "ANALYZING"
  | "ANALYZED"
  | "DESIGNING"
  | "GENERATING"
  | "GENERATED"
  | "ESTIMATED"
  | "COMPLETED"
  | "FAILED";

// Allowed transitions. GENERATING/ANALYZING/FAILED are recoverable states.
const PROJECT_TRANSITIONS: Record<ProjectStatus, ProjectStatus[]> = {
  DRAFT: ["UPLOADED", "FAILED"],
  UPLOADED: ["ANALYZING", "ANALYZED", "FAILED"],
  ANALYZING: ["ANALYZED", "FAILED"],
  ANALYZED: ["DESIGNING", "ANALYZING", "FAILED"],
  DESIGNING: ["GENERATING", "GENERATED", "ANALYZED", "FAILED"],
  GENERATING: ["GENERATED", "DESIGNING", "FAILED"],
  GENERATED: ["ESTIMATED", "DESIGNING", "GENERATING", "COMPLETED", "FAILED"],
  ESTIMATED: ["DESIGNING", "GENERATING", "GENERATED", "COMPLETED", "FAILED"],
  COMPLETED: ["DESIGNING", "GENERATING", "GENERATED", "ESTIMATED", "FAILED"],
  FAILED: ["UPLOADED", "ANALYZING", "ANALYZED", "DESIGNING", "GENERATING", "GENERATED", "ESTIMATED", "COMPLETED"],
};

export function canTransitionProject(from: ProjectStatus, to: ProjectStatus): boolean {
  if (from === to) return true;
  return PROJECT_TRANSITIONS[from]?.includes(to) ?? false;
}

export type DesignStatus = "DRAFT" | "READY" | "GENERATING" | "GENERATED" | "ESTIMATED" | "FAILED";

const DESIGN_TRANSITIONS: Record<DesignStatus, DesignStatus[]> = {
  DRAFT: ["READY", "GENERATING", "FAILED"],
  READY: ["GENERATING", "READY", "FAILED"],
  GENERATING: ["GENERATED", "READY", "DRAFT", "FAILED"],
  GENERATED: ["ESTIMATED", "GENERATING", "READY", "FAILED"],
  ESTIMATED: ["GENERATING", "GENERATED", "READY", "FAILED"],
  FAILED: ["DRAFT", "READY", "GENERATING", "GENERATED", "ESTIMATED"],
};

export function canTransitionDesign(from: DesignStatus, to: DesignStatus): boolean {
  if (from === to) return true;
  return DESIGN_TRANSITIONS[from]?.includes(to) ?? false;
}
