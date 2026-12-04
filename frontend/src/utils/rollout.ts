export type PhaseTone = 'healthy' | 'progressing' | 'degraded' | 'neutral';

export function phaseTone(phase?: string | null): PhaseTone {
  const value = (phase || 'unknown').toLowerCase();
  if (value === 'healthy') return 'healthy';
  if (value === 'progressing' || value === 'paused') return 'progressing';
  if (['degraded', 'unhealthy', 'aborted', 'failed'].includes(value)) return 'degraded';
  return 'neutral';
}

export function numberValue(value: unknown): number {
  return typeof value === 'number' ? value : Number(value || 0);
}

export function textValue(value: unknown): string {
  return typeof value === 'string' ? value : '—';
}

export function logicalCanaryStep(currentStepIndex: number, configuredSteps: number): number {
  if (configuredSteps <= 0) return 0;
  return Math.min(configuredSteps, Math.floor(currentStepIndex / 2) + 1);
}

export function canaryProgress(isHealthy: boolean, logicalStep: number, stepCount: number): number {
  if (isHealthy) return 100;
  return stepCount > 0 ? Math.min(96, Math.round((logicalStep / stepCount) * 100)) : 0;
}
