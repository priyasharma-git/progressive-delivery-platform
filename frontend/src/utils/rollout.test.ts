import { describe, expect, it } from 'vitest';
import { canaryProgress, logicalCanaryStep, numberValue, phaseTone, textValue } from './rollout';

describe('rollout helpers', () => {
  it.each([
    ['Healthy', 'healthy'],
    ['Paused', 'progressing'],
    ['Progressing', 'progressing'],
    ['Degraded', 'degraded'],
    ['Aborted', 'degraded'],
    ['Unknown phase', 'neutral'],
  ] as const)('maps %s to the %s phase tone', (phase, expected) => {
    expect(phaseTone(phase)).toBe(expected);
  });

  it('maps Argo internal canary indexes to user-facing steps', () => {
    expect(logicalCanaryStep(0, 3)).toBe(1);
    expect(logicalCanaryStep(1, 3)).toBe(1);
    expect(logicalCanaryStep(2, 3)).toBe(2);
    expect(logicalCanaryStep(5, 3)).toBe(3);
    expect(logicalCanaryStep(5, 0)).toBe(0);
  });

  it('keeps in-progress canary progress below completion until healthy', () => {
    expect(canaryProgress(false, 1, 3)).toBe(33);
    expect(canaryProgress(false, 3, 3)).toBe(96);
    expect(canaryProgress(true, 1, 3)).toBe(100);
    expect(canaryProgress(false, 0, 0)).toBe(0);
  });

  it('normalizes unknown API values for display', () => {
    expect(numberValue('3')).toBe(3);
    expect(numberValue(undefined)).toBe(0);
    expect(textValue('revision-7')).toBe('revision-7');
    expect(textValue(null)).toBe('—');
  });
});
