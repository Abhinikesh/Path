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
export type NodeType = 'task' | 'milestone' | 'recurring' | 'note';
export type NodeStatus = 'todo' | 'in_progress' | 'completed' | 'skipped';
export type EdgeType = 'prerequisite' | 'sequence' | 'blocks' | 'related';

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
    ai_configured: boolean;
  };
}

export interface CapabilitiesResponse {
  categories: RoadmapCategory[];
  planning_modes: PlanningMode[];
  node_statuses: NodeStatus[];
  edge_types: EdgeType[];
  schema_version: number;
}
