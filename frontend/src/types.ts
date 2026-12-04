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
  message: string | null;
  desiredReplicas: number;
  status: Record<string, unknown>;
}

export interface CanaryStep {
  weight: number;
  pauseSeconds: number;
}

export type RolloutStrategy = 'CANARY' | 'BLUE_GREEN';
export type RolloutAction = 'pause' | 'resume' | 'promote' | 'promote/full' | 'abort';

export interface RolloutHistoryEntry {
  id: string;
  rolloutName: string;
  namespace: string;
  action: string;
  phase: string | null;
  message: string | null;
  occurredAt: string;
}

export interface RolloutPlan {
  image: string;
  replicas: number;
  strategy: RolloutStrategy;
  steps: CanaryStep[];
}

export interface RolloutConfiguration extends RolloutPlan {
  applicationId: string;
  updatedAt: string;
}

export interface ApplicationFormValues {
  name: string;
  namespace: string;
  targetDeployment: string;
}
