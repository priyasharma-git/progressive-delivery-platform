import { beforeEach, describe, expect, it, vi } from 'vitest';
import { rolloutsApi } from './rollouts';

describe('rollouts API', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(new Response(JSON.stringify({ name: 'payments' }), { status: 200 })),
    );
  });

  it('encodes application identifiers in rollout URLs', async () => {
    await rolloutsApi.get('app/with spaces');
    expect(fetch).toHaveBeenCalledWith('/api/v1/applications/app%2Fwith%20spaces/rollout', {
      headers: { 'Content-Type': 'application/json' },
    });
  });

  it('submits the selected rollout action', async () => {
    await rolloutsApi.action('app-1', 'promote/full');
    expect(fetch).toHaveBeenCalledWith('/api/v1/applications/app-1/rollout/promote/full', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
  });

  it('sends the rollout plan when creating a rollout', async () => {
    const plan = {
      image: 'payments:v2',
      replicas: 3,
      strategy: 'BLUE_GREEN' as const,
      steps: [],
    };
    await rolloutsApi.create('app-1', plan);
    expect(fetch).toHaveBeenCalledWith('/api/v1/applications/app-1/rollout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(plan),
    });
  });
});
