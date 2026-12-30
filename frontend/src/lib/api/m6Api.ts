import { env } from '@/config/env';
import { ApiError, apiFetch } from '@/lib/api/client';
import type {
  Difficulty,
  NodeStatus,
  NodeType,
  PlanningMode,
  ProblemDetails,
  RoadmapCategory,
  RoadmapProgress,
} from '@/types/roadmap';

export interface ShareLinkResponse {
  id: string;
  roadmap_id: string;
  permission: 'read';
  expires_at?: string | null;
  revoked_at?: string | null;
  created_at: string;
}

export interface ShareLinkCreatedResponse extends ShareLinkResponse {
  share_token: string;
}

export interface PublicPhaseView {
  id: string;
  title: string;
  description?: string | null;
  sort_order: number;
}

export interface PublicNodeView {
  id: string;
  phase_id?: string | null;
  parent_id?: string | null;
  node_type: NodeType;
  title: string;
  description?: string | null;
  status: NodeStatus;
  difficulty?: Difficulty | null;
  estimated_minutes?: number | null;
  day_offset?: number | null;
  time_of_day?: string | null;
  recurrence_rule?: string | null;
  sort_order: number;
}

export interface PublicRoadmapView {
  title: string;
  description?: string | null;
  category: RoadmapCategory;
  planning_mode: PlanningMode;
  progress: RoadmapProgress;
  phases: PublicPhaseView[];
  nodes: PublicNodeView[];
  updated_at: string;
}

export type ExportFormat = 'pdf' | 'json' | 'csv' | 'markdown';

export type ChangeDecision = 'pending' | 'accepted' | 'rejected';

export interface ProposedChangeItem {
  change_id: string;
  change_type: string;
  entity_id?: string | null;
  entity_title?: string | null;
  current_value: Record<string, unknown>;
  proposed_value: Record<string, unknown>;
  reason: string;
  source_reference?: string | null;
  decision: ChangeDecision;
  destructive: boolean;
  conflict_warning?: string | null;
  skipped_protected_fields: string[];
}

export interface ReassessmentProposalDetail {
  id: string;
  roadmap_id: string;
  base_version: number;
  status: 'pending' | 'applied' | 'cancelled';
  summary: string;
  instructions: string;
  provider: string;
  model: string;
  fallback_used: boolean;
  changes: ProposedChangeItem[];
  warnings: string[];
  applied_revision_number?: number | null;
  created_at: string;
  updated_at: string;
}

export interface ApplyReassessmentResponse {
  proposal_id: string;
  roadmap_id: string;
  applied_count: number;
  skipped_count: number;
  revision_number: number;
  applied_at: string;
}

export interface RevisionSummaryResponse {
  id: string;
  roadmap_id: string;
  revision_number: number;
  reason: 'initial' | 'manual_edit' | 'ai_reassess' | 'approve' | 'restore';
  diff_summary: Record<string, unknown>;
  created_at: string;
}

export interface RevisionRestoreResponse {
  roadmap_id: string;
  restored_from_revision: number;
  new_revision_number: number;
  restored_at: string;
}

// --- Sharing ---

export function listShares(accessToken: string, roadmapId: string): Promise<ShareLinkResponse[]> {
  return apiFetch<ShareLinkResponse[]>(`/roadmaps/${roadmapId}/shares`, { accessToken });
}

export function createShareLink(
  accessToken: string,
  roadmapId: string,
  expiresInDays: number | null,
): Promise<ShareLinkCreatedResponse> {
  return apiFetch<ShareLinkCreatedResponse>(`/roadmaps/${roadmapId}/shares`, {
    accessToken,
    method: 'POST',
    body: JSON.stringify({ expires_in_days: expiresInDays }),
  });
}

export function revokeShareLink(
  accessToken: string,
  roadmapId: string,
  shareId: string,
): Promise<ShareLinkResponse> {
  return apiFetch<ShareLinkResponse>(`/roadmaps/${roadmapId}/shares/${shareId}/revoke`, {
    accessToken,
    method: 'POST',
  });
}

export function fetchPublicRoadmap(shareToken: string): Promise<PublicRoadmapView> {
  return apiFetch<PublicRoadmapView>(`/public/shares/${encodeURIComponent(shareToken)}`);
}

// --- Exports ---

export async function downloadRoadmapExport(
  accessToken: string,
  roadmapId: string,
  format: ExportFormat,
  filenameHint: string,
): Promise<void> {
  const response = await fetch(`${env.apiBaseUrl}/roadmaps/${roadmapId}/export/${format}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    let problem: ProblemDetails | undefined;
    try {
      problem = (await response.json()) as ProblemDetails;
    } catch {
      problem = undefined;
    }
    throw new ApiError(
      problem?.detail || `Export failed (${response.status}).`,
      response.status,
      problem?.code || `http_${response.status}`,
      problem,
    );
  }
  const blob = await response.blob();
  const ext = format === 'markdown' ? 'md' : format;
  const safeName =
    filenameHint
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'roadmap';
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${safeName}.${ext}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

// --- Reassessment ---

export function startReassessment(
  accessToken: string,
  roadmapId: string,
  instructions: string,
  additionalContext?: string,
): Promise<ReassessmentProposalDetail> {
  return apiFetch<ReassessmentProposalDetail>(`/roadmaps/${roadmapId}/reassess`, {
    accessToken,
    method: 'POST',
    body: JSON.stringify({
      instructions,
      additional_context: additionalContext?.trim() || null,
    }),
  });
}

export function updateReassessmentDecisions(
  accessToken: string,
  roadmapId: string,
  proposalId: string,
  decisions: Record<string, ChangeDecision>,
): Promise<ReassessmentProposalDetail> {
  return apiFetch<ReassessmentProposalDetail>(
    `/roadmaps/${roadmapId}/reassess/${proposalId}/decisions`,
    {
      accessToken,
      method: 'PATCH',
      body: JSON.stringify({ decisions }),
    },
  );
}

export function applyReassessmentProposal(
  accessToken: string,
  roadmapId: string,
  proposalId: string,
  confirmDestructive: boolean,
): Promise<ApplyReassessmentResponse> {
  return apiFetch<ApplyReassessmentResponse>(
    `/roadmaps/${roadmapId}/reassess/${proposalId}/apply`,
    {
      accessToken,
      method: 'POST',
      body: JSON.stringify({ confirm_destructive: confirmDestructive }),
    },
  );
}

// --- Revisions ---

export function listRevisions(
  accessToken: string,
  roadmapId: string,
): Promise<RevisionSummaryResponse[]> {
  return apiFetch<RevisionSummaryResponse[]>(`/roadmaps/${roadmapId}/revisions`, { accessToken });
}

export function restoreRevision(
  accessToken: string,
  roadmapId: string,
  revisionNumber: number,
): Promise<RevisionRestoreResponse> {
  return apiFetch<RevisionRestoreResponse>(
    `/roadmaps/${roadmapId}/revisions/${revisionNumber}/restore`,
    {
      accessToken,
      method: 'POST',
    },
  );
}
