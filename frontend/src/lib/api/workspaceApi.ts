import { env } from '@/config/env';
import { ApiError, apiFetch } from '@/lib/api/client';
import type {
  DraftApprovalResponse,
  DraftGenerationResponse,
  ExtractedDocumentResponse,
  GenerateRoadmapRequest,
  ProblemDetails,
  RoadmapCreateRequest,
  RoadmapDetail,
  RoadmapNode,
  RoadmapNodeCreate,
  RoadmapNodeUpdate,
  RoadmapSummary,
  RoadmapUpdateRequest,
} from '@/types/roadmap';

export function listRoadmaps(accessToken: string): Promise<RoadmapSummary[]> {
  return apiFetch<RoadmapSummary[]>('/roadmaps', { accessToken });
}

export function createRoadmap(
  accessToken: string,
  payload: RoadmapCreateRequest,
): Promise<RoadmapSummary> {
  return apiFetch<RoadmapSummary>('/roadmaps', {
    accessToken,
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function getRoadmapDetail(accessToken: string, roadmapId: string): Promise<RoadmapDetail> {
  return apiFetch<RoadmapDetail>(`/roadmaps/${roadmapId}/detail`, { accessToken });
}

export function updateRoadmap(
  accessToken: string,
  roadmapId: string,
  payload: RoadmapUpdateRequest,
): Promise<RoadmapSummary> {
  return apiFetch<RoadmapSummary>(`/roadmaps/${roadmapId}`, {
    accessToken,
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteRoadmap(accessToken: string, roadmapId: string): Promise<void> {
  return apiFetch<void>(`/roadmaps/${roadmapId}`, {
    accessToken,
    method: 'DELETE',
  });
}

export function createNode(
  accessToken: string,
  roadmapId: string,
  payload: RoadmapNodeCreate,
): Promise<RoadmapNode> {
  return apiFetch<RoadmapNode>(`/roadmaps/${roadmapId}/nodes`, {
    accessToken,
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateNode(
  accessToken: string,
  roadmapId: string,
  nodeId: string,
  payload: RoadmapNodeUpdate,
): Promise<RoadmapNode> {
  return apiFetch<RoadmapNode>(`/roadmaps/${roadmapId}/nodes/${nodeId}`, {
    accessToken,
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteNode(accessToken: string, roadmapId: string, nodeId: string): Promise<void> {
  return apiFetch<void>(`/roadmaps/${roadmapId}/nodes/${nodeId}`, {
    accessToken,
    method: 'DELETE',
  });
}

export async function uploadSourceDocument(
  accessToken: string,
  file: File,
): Promise<ExtractedDocumentResponse> {
  const form = new FormData();
  form.append('file', file);

  const response = await fetch(`${env.apiBaseUrl}/sources/upload`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
    body: form,
  });

  if (!response.ok) {
    let problem: ProblemDetails | undefined;
    try {
      problem = (await response.json()) as ProblemDetails;
    } catch {
      problem = undefined;
    }
    throw new ApiError(
      problem?.detail || `Upload failed with status ${response.status}`,
      response.status,
      problem?.code || `http_${response.status}`,
      problem,
    );
  }

  return (await response.json()) as ExtractedDocumentResponse;
}

export function generateRoadmapDraft(
  accessToken: string,
  payload: GenerateRoadmapRequest,
): Promise<DraftGenerationResponse> {
  return apiFetch<DraftGenerationResponse>('/roadmaps/generate', {
    accessToken,
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function approveRoadmapDraft(
  accessToken: string,
  roadmapId: string,
): Promise<DraftApprovalResponse> {
  return apiFetch<DraftApprovalResponse>(`/roadmaps/${roadmapId}/approve`, {
    accessToken,
    method: 'POST',
  });
}

export async function streamRoadmapGeneration(
  accessToken: string,
  payload: GenerateRoadmapRequest,
  onStage: (stage: string, message: string) => void,
  signal?: AbortSignal,
): Promise<DraftGenerationResponse> {
  const response = await fetch(`${env.apiBaseUrl}/roadmaps/generate/stream`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    },
    body: JSON.stringify(payload),
    signal,
  });

  if (!response.ok || !response.body) {
    let problem: ProblemDetails | undefined;
    try {
      problem = (await response.json()) as ProblemDetails;
    } catch {
      problem = undefined;
    }
    throw new ApiError(
      problem?.detail || `Generation failed with status ${response.status}`,
      response.status,
      problem?.code || `http_${response.status}`,
      problem,
    );
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let completed: DraftGenerationResponse | null = null;

  while (true) {
    const { value, done } = await reader.read();
    if (done) {
      break;
    }
    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split('\n\n');
    buffer = frames.pop() ?? '';

    for (const frame of frames) {
      const lines = frame.split('\n');
      let eventName = 'message';
      let dataLine = '';
      for (const line of lines) {
        if (line.startsWith('event:')) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataLine += line.slice(5).trim();
        }
      }
      if (!dataLine) {
        continue;
      }
      const parsed = JSON.parse(dataLine) as {
        stage?: string;
        message?: string;
        code?: string;
        data?: DraftGenerationResponse;
      };
      if (eventName === 'stage' && parsed.stage) {
        onStage(parsed.stage, parsed.message ?? '');
      } else if (eventName === 'completed' && parsed.data) {
        completed = parsed.data;
      } else if (eventName === 'error') {
        throw new ApiError(
          parsed.message || 'AI roadmap generation failed.',
          503,
          parsed.code || 'generation_failed',
        );
      }
    }
  }

  if (!completed) {
    throw new ApiError(
      'Generation stream ended before returning a roadmap draft.',
      502,
      'incomplete_stream',
    );
  }
  return completed;
}
