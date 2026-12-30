/**
 * Core domain types mirroring /contracts/openapi.json and /contracts/roadmap_schema.v1.json.
 * Kept brand-agnostic and aligned with backend Pydantic enums for web & future Android parity.
 */
export type RoadmapCategory =
  | 'daily_routine'
  | 'learning'
  | 'academic'
  | 'software_project'
  | 'business_plan'
  | 'fitness_wellness'
  | 'travel'
  | 'general';

export type PlanningMode =
  'chronological' | 'dependency_dag' | 'milestone_phased' | 'recurring_cadence' | 'hybrid';

export type RoadmapStatus = 'draft' | 'active' | 'archived';
export type PhaseType = 'phase' | 'day' | 'week' | 'sprint' | 'section';
export type NodeType = 'task' | 'milestone' | 'recurring' | 'note';
export type NodeStatus = 'todo' | 'in_progress' | 'completed' | 'skipped';
export type Difficulty = 'easy' | 'medium' | 'hard';
export type EdgeType = 'prerequisite' | 'sequence' | 'blocks' | 'related';
export type ResourceType = 'link' | 'document' | 'book' | 'video' | 'note';
export type SourceType = 'text' | 'pdf' | 'docx';

export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  code: string;
  instance?: string | null;
  request_id?: string | null;
  errors?: Array<{ field: string; message: string }>;
}

export interface HealthResponse {
  status: string;
  service: string;
  version: string;
  environment: string;
  api_version: string;
  capabilities: {
    auth_configured: boolean;
    database_configured: boolean;
    sql_database_configured?: boolean;
    ai_configured: boolean;
    ai_primary_configured?: boolean;
    ai_fallback_configured?: boolean;
  };
}

export interface CapabilitiesResponse {
  categories: RoadmapCategory[];
  planning_modes: PlanningMode[];
  node_statuses: NodeStatus[];
  edge_types: EdgeType[];
  schema_version: number;
}

export interface SourceSegment {
  segment_id: string;
  page?: number | null;
  heading?: string | null;
  text: string;
}

export interface RoadmapProgress {
  total_nodes: number;
  completed_nodes: number;
  skipped_nodes: number;
  in_progress_nodes: number;
  progress_pct: number;
}

export interface RoadmapMetadata {
  assumptions: string[];
  unmapped_segment_ids: string[];
  source_coverage_pct?: number | null;
  extra: Record<string, unknown>;
}

export interface RoadmapPhase {
  id: string;
  roadmap_id: string;
  title: string;
  description?: string | null;
  phase_type: PhaseType;
  sort_order: number;
  metadata: Record<string, unknown>;
}

export interface NodeResource {
  id: string;
  node_id: string;
  resource_type: ResourceType;
  title: string;
  url?: string | null;
  description?: string | null;
  sort_order: number;
}

export interface RoadmapNode {
  id: string;
  roadmap_id: string;
  phase_id?: string | null;
  parent_node_id?: string | null;
  node_type: NodeType;
  title: string;
  description?: string | null;
  completion_criteria?: string | null;
  difficulty?: Difficulty | null;
  estimated_minutes?: number | null;
  recurrence_rule?: string | null;
  day_offset?: number | null;
  time_of_day?: string | null;
  status: NodeStatus;
  notes?: string | null;
  sort_order: number;
  position_x?: number | null;
  position_y?: number | null;
  source_refs: string[];
  resources: NodeResource[];
  is_user_edited: boolean;
  edited_fields: string[];
  locked_by_user: boolean;
  version: number;
  status_updated_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface RoadmapEdge {
  id: string;
  roadmap_id: string;
  source_node_id: string;
  target_node_id: string;
  edge_type: EdgeType;
  created_at: string;
}

export interface RoadmapSummary {
  id: string;
  title: string;
  description?: string | null;
  category: RoadmapCategory;
  planning_mode: PlanningMode;
  status: RoadmapStatus;
  progress: RoadmapProgress;
  estimated_minutes?: number | null;
  schema_version: number;
  created_at: string;
  updated_at: string;
}

export interface RoadmapDetail extends RoadmapSummary {
  metadata: RoadmapMetadata;
  phases: RoadmapPhase[];
  nodes: RoadmapNode[];
  edges: RoadmapEdge[];
}

export interface RoadmapCreateRequest {
  title: string;
  description?: string | null;
  category: RoadmapCategory;
  planning_mode: PlanningMode;
}

export interface RoadmapUpdateRequest {
  title?: string;
  description?: string | null;
  category?: RoadmapCategory;
  planning_mode?: PlanningMode;
  status?: RoadmapStatus;
}

export interface RoadmapNodeCreate {
  phase_id?: string | null;
  parent_node_id?: string | null;
  node_type?: NodeType;
  title: string;
  description?: string | null;
  completion_criteria?: string | null;
  difficulty?: Difficulty | null;
  estimated_minutes?: number | null;
  recurrence_rule?: string | null;
  day_offset?: number | null;
  time_of_day?: string | null;
  notes?: string | null;
  sort_order?: number;
}

export interface RoadmapNodeUpdate {
  phase_id?: string | null;
  parent_node_id?: string | null;
  node_type?: NodeType;
  title?: string;
  description?: string | null;
  completion_criteria?: string | null;
  difficulty?: Difficulty | null;
  estimated_minutes?: number | null;
  recurrence_rule?: string | null;
  day_offset?: number | null;
  time_of_day?: string | null;
  status?: NodeStatus;
  notes?: string | null;
  sort_order?: number;
  position_x?: number | null;
  position_y?: number | null;
  locked_by_user?: boolean;
  expected_version?: number;
}

export interface ExtractedDocumentResponse {
  source_type: SourceType;
  original_filename?: string | null;
  mime_type: string;
  sha256_hash: string;
  page_count?: number | null;
  used_ocr: boolean;
  chunk_count: number;
  segment_count: number;
  raw_text: string;
  segments: SourceSegment[];
  warnings: string[];
}

export interface DraftPhase {
  temp_id: string;
  title: string;
  description?: string | null;
  phase_type: PhaseType;
  sort_order: number;
}

export interface DraftNode {
  temp_id: string;
  phase_temp_id?: string | null;
  parent_temp_id?: string | null;
  node_type: NodeType;
  title: string;
  description?: string | null;
  completion_criteria?: string | null;
  difficulty?: Difficulty | null;
  estimated_minutes?: number | null;
  recurrence_rule?: string | null;
  day_offset?: number | null;
  time_of_day?: string | null;
  sort_order: number;
  source_refs: string[];
}

export interface DraftEdge {
  source_temp_id: string;
  target_temp_id: string;
  edge_type: EdgeType;
}

export interface RoadmapDraftOutput {
  title: string;
  description?: string | null;
  category: RoadmapCategory;
  planning_mode: PlanningMode;
  phases: DraftPhase[];
  nodes: DraftNode[];
  edges: DraftEdge[];
  assumptions: string[];
  unmapped_segment_ids: string[];
}

export interface CompletenessReport {
  total_segments: number;
  covered_segments: number;
  coverage_pct: number;
  unmapped_segment_ids: string[];
  preserved_source_notes: string[];
  warnings: string[];
}

export interface DraftGenerationResponse {
  run_id: string;
  roadmap_id?: string | null;
  status: 'draft';
  persisted: boolean;
  provider_used: string;
  model_used: string;
  fallback_used: boolean;
  prompt_version: string;
  classification_reasons: string[];
  draft: RoadmapDraftOutput;
  completeness: CompletenessReport;
  warnings: string[];
}

export interface DraftApprovalResponse {
  roadmap_id: string;
  status: 'active';
  revision_number: number;
  approved_at: string;
}

export interface GenerateRoadmapRequest {
  raw_text?: string;
  source_filename?: string | null;
  source_type?: SourceType;
  source_segments?: SourceSegment[] | null;
  preferred_category?: RoadmapCategory | null;
  preferred_planning_mode?: PlanningMode | null;
  idempotency_key?: string | null;
}

export const CATEGORY_LABELS: Record<RoadmapCategory, string> = {
  daily_routine: 'Daily Routine',
  learning: 'Learning',
  academic: 'Academic',
  software_project: 'Software Project',
  business_plan: 'Business Plan',
  fitness_wellness: 'Fitness',
  travel: 'Travel',
  general: 'General',
};

export const PLANNING_MODE_LABELS: Record<PlanningMode, string> = {
  chronological: 'Chronological',
  dependency_dag: 'Dependency Graph',
  milestone_phased: 'Milestone Phased',
  recurring_cadence: 'Recurring Cadence',
  hybrid: 'Hybrid',
};
