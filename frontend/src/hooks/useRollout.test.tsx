import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../api';
import { useRollout } from './useRollout';

vi.mock('../api', () => ({
  api: {
    getRollout: vi.fn(),
    getRolloutHistory: vi.fn(),
  },
}));

const sampleRollout = {
  name: 'payments',
  namespace: 'production',
  phase: 'Healthy',
  message: 'All replicas are ready',
  desiredReplicas: 2,
  image: 'payments:v2',
  strategy: 'BLUE_GREEN' as const,
  steps: [],
  status: {},
};

describe('useRollout', () => {
  beforeEach(() => {
    vi.mocked(api.getRollout).mockReset();
    vi.mocked(api.getRolloutHistory).mockReset();
  });

  it('loads the selected rollout and its action history', async () => {
    vi.mocked(api.getRollout).mockResolvedValue(sampleRollout);
    vi.mocked(api.getRolloutHistory).mockResolvedValue([]);
    const { result } = renderHook(() => useRollout('app-1'));

    await waitFor(() => expect(result.current.rollout?.name).toBe('payments'));
    expect(api.getRolloutHistory).toHaveBeenCalledWith('app-1');
    expect(result.current.rolloutMissing).toBe(false);
  });

  it('treats a missing rollout as a create-ready state', async () => {
    vi.mocked(api.getRollout).mockRejectedValue(new Error('Request failed (404)'));
    const { result } = renderHook(() => useRollout('app-1'));

    await waitFor(() => expect(result.current.rolloutMissing).toBe(true));
    expect(result.current.rollout).toBeNull();
    expect(result.current.history).toEqual([]);
  });

  it('refreshes a rollout on demand', async () => {
    vi.mocked(api.getRollout).mockResolvedValue(sampleRollout);
    vi.mocked(api.getRolloutHistory).mockResolvedValue([]);
    const { result } = renderHook(() => useRollout('app-1'));

    await waitFor(() => expect(result.current.rollout).not.toBeNull());
    await act(async () => {
      await result.current.loadRollout('app-1');
    });
    expect(api.getRollout).toHaveBeenCalledTimes(2);
  });
});
