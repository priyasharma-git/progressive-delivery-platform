import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../api';
import { useApplications } from './useApplications';

vi.mock('../api', () => ({
  api: {
    applications: vi.fn(),
  },
}));

const rows = [
  {
    id: 'app-1',
    name: 'payments',
    namespace: 'production',
    targetDeployment: 'payments',
    createdAt: '2026-01-01',
  },
  {
    id: 'app-2',
    name: 'catalog',
    namespace: 'staging',
    targetDeployment: 'catalog',
    createdAt: '2026-01-02',
  },
];

describe('useApplications', () => {
  beforeEach(() => vi.mocked(api.applications).mockReset());

  it('loads applications and selects the first result by default', async () => {
    vi.mocked(api.applications).mockResolvedValue(rows);
    const { result } = renderHook(() => useApplications());

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.applications).toEqual(rows);
    expect(result.current.selectedId).toBe('app-1');
  });

  it('reports API errors and finishes loading', async () => {
    vi.mocked(api.applications).mockResolvedValue(null as unknown as typeof rows);
    const { result } = renderHook(() => useApplications());

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe('Unable to connect to the API');
  });

  it('keeps the current selection on refresh if it still exists', async () => {
    vi.mocked(api.applications).mockResolvedValue(rows);
    const { result } = renderHook(() => useApplications());
    await waitFor(() => expect(result.current.selectedId).toBe('app-1'));

    act(() => result.current.setSelectedId('app-2'));
    await act(async () => {
      await result.current.loadApplications();
    });
    expect(result.current.selectedId).toBe('app-2');
  });
});
