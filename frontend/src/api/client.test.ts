import { beforeEach, describe, expect, it, vi } from 'vitest';
import { request } from './client';

const jsonResponse = (body: unknown, status = 200) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  }) as Response;

const textResponse = (status: number) =>
  ({
    ok: false,
    status,
    json: async () => {
      throw new Error('Response is not valid JSON');
    },
  }) as unknown as Response;

describe('API request client', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  it('prefixes the API path and returns successful JSON', async () => {
    vi.mocked(fetch).mockResolvedValue(jsonResponse({ id: 'app-1' }));

    await expect(request<{ id: string }>('/applications')).resolves.toEqual({ id: 'app-1' });
    expect(fetch).toHaveBeenCalledWith('/api/v1/applications', {
      headers: { 'Content-Type': 'application/json' },
    });
  });

  it('returns undefined for a successful no-content response', async () => {
    vi.mocked(fetch).mockResolvedValue(jsonResponse(null, 204));
    await expect(request<void>('/rollout/abort', { method: 'POST' })).resolves.toBeUndefined();
  });

  it('surfaces the backend message for failed JSON responses', async () => {
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse({ message: 'Rollout is already progressing' }, 409),
    );
    await expect(request('/rollout')).rejects.toThrow('Rollout is already progressing');
  });

  it('falls back to the HTTP status for non-JSON errors', async () => {
    vi.mocked(fetch).mockResolvedValue(textResponse(503));
    await expect(request('/applications')).rejects.toThrow('Request failed (503)');
  });
});
