import { env } from '@/config/env';
import type { HealthResponse, ProblemDetails } from '@/types/roadmap';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly problem?: ProblemDetails;

  constructor(message: string, status: number, code: string, problem?: ProblemDetails) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.problem = problem;
  }
}

export interface RequestOptions extends Omit<RequestInit, 'headers'> {
  accessToken?: string;
  headers?: Record<string, string>;
}

/**
 * Minimal versioned REST API client.
 * Completely decouples the frontend from backend implementation details.
 */
export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { accessToken, headers, ...init } = options;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${env.apiBaseUrl}${normalizedPath}`;

  const mergedHeaders: Record<string, string> = {
    Accept: 'application/json',
    ...headers,
  };
  if (init.body && !mergedHeaders['Content-Type']) {
    mergedHeaders['Content-Type'] = 'application/json';
  }
  if (accessToken) {
    mergedHeaders['Authorization'] = `Bearer ${accessToken}`;
  }

  const response = await fetch(url, { ...init, headers: mergedHeaders });
  if (!response.ok) {
    let problem: ProblemDetails | undefined;
    try {
      problem = (await response.json()) as ProblemDetails;
    } catch {
      problem = undefined;
    }
    throw new ApiError(
      problem?.detail || `Request failed with status ${response.status}`,
      response.status,
      problem?.code || `http_${response.status}`,
      problem,
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

export interface ProfileResponse {
  id: string;
  email: string | null;
  display_name: string | null;
  avatar_url: string | null;
  timezone: string;
  preferences: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return apiFetch<HealthResponse>('/health', { signal });
}

export function fetchMyProfile(
  accessToken: string,
  signal?: AbortSignal,
): Promise<ProfileResponse> {
  return apiFetch<ProfileResponse>('/profile/me', { accessToken, signal });
}
