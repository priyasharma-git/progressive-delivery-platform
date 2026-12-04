export interface Application {
  id: string;
  name: string;
  namespace: string;
  targetDeployment: string;
  createdAt: string;
}

export interface Rollout {
  name: string;
  namespace: string;
  phase: string | null;
  lifecycleState?: string | null;
  message: string | null;
  desiredReplicas: number;
  image: string | null;
  stableImage?: string | null;
  strategy: RolloutStrategy;
  steps: CanaryStep[];
  status: Record<string, unknown>;
}

export interface CanaryStep {
  weight: number;
  pauseSeconds: number;
}

export type RolloutStrategy = 'CANARY' | 'BLUE_GREEN';

export interface RolloutHistoryEntry {
  id: string;
  rolloutName: string;
  namespace: string;
  action: string;
  phase: string | null;
  message: string | null;
  occurredAt: string;
}

export interface RolloutConfiguration extends RolloutPlan {
  applicationId: string;
  updatedAt: string;
}

export interface RolloutPlan {
  image: string;
  replicas: number;
  strategy: RolloutStrategy;
  steps: CanaryStep[];
}

const request = async <T,>(path: string, init?: RequestInit): Promise<T> => {
  const response = await fetch(path, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers }
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const body = await response.json();
      message = body.message || body.detail || body.error || message;
      if (body.errors) message = Object.values(body.errors).join(', ');
    } catch {
      // Keep the status-based message when the response is not JSON.
    }
    throw new Error(message);
  }

  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
};

export const api = {
  applications: () => request<Application[]>('/api/v1/applications'),
  registerApplication: (body: Omit<Application, 'id' | 'createdAt'>) =>
    request<Application>('/api/v1/applications', { method: 'POST', body: JSON.stringify(body) }),
  getRollout: (id: string) =>
    request<Rollout>(`/api/v1/applications/${id}/rollout`),
  getRolloutHistory: (id: string) =>
    request<RolloutHistoryEntry[]>(`/api/v1/applications/${id}/rollout/history`),
  getRolloutConfiguration: (id: string) =>
    request<RolloutConfiguration | null>(`/api/v1/applications/${id}/rollout/configuration`),
  createRollout: (id: string, body: RolloutPlan) =>
    request<Rollout>(`/api/v1/applications/${id}/rollout`, { method: 'POST', body: JSON.stringify(body) }),
  updateRollout: (id: string, body: RolloutPlan) =>
    request<Rollout>(`/api/v1/applications/${id}/rollout`, { method: 'PUT', body: JSON.stringify(body) }),
  action: (id: string, action: 'pause' | 'resume' | 'promote' | 'promote/full' | 'abort' | 'retry') =>
    request<Rollout>(`/api/v1/applications/${id}/rollout/${action}`, { method: 'POST' })
};