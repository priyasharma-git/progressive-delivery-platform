import { request } from './client';
import type {
  Rollout,
  RolloutAction,
  RolloutConfiguration,
  RolloutHistoryEntry,
  RolloutPlan,
} from '../types';

const applicationPath = (id: string) => `/applications/${encodeURIComponent(id)}`;

export const rolloutsApi = {
  get: (id: string) => request<Rollout>(`${applicationPath(id)}/rollout`),
  history: (id: string) => request<RolloutHistoryEntry[]>(`${applicationPath(id)}/rollout/history`),
  configuration: (id: string) =>
    request<RolloutConfiguration | null>(`${applicationPath(id)}/rollout/configuration`),
  create: (id: string, body: RolloutPlan) =>
    request<Rollout>(`${applicationPath(id)}/rollout`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  update: (id: string, body: RolloutPlan) =>
    request<Rollout>(`${applicationPath(id)}/rollout`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  action: (id: string, action: RolloutAction) =>
    request<Rollout>(`${applicationPath(id)}/rollout/${action}`, { method: 'POST' }),
};
