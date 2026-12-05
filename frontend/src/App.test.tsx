import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { api } from './api';
import { useApplications } from './hooks/useApplications';
import { useRollout } from './hooks/useRollout';

vi.mock('./hooks/useApplications', () => ({ useApplications: vi.fn() }));
vi.mock('./hooks/useRollout', () => ({ useRollout: vi.fn() }));
vi.mock('./hooks/usePolling', () => ({ usePolling: vi.fn() }));
vi.mock('./api', () => ({
  api: {
    registerApplication: vi.fn(),
    applications: vi.fn(),
    getRollout: vi.fn(),
    getRolloutHistory: vi.fn(),
    getRolloutConfiguration: vi.fn(),
    createRollout: vi.fn(),
    updateRollout: vi.fn(),
    action: vi.fn(),
  },
}));

const application = {
  id: 'app-1',
  name: 'payments',
  namespace: 'production',
  targetDeployment: 'payments',
  createdAt: '2026-01-01',
};
const rollout = {
  name: 'payments',
  namespace: 'production',
  phase: 'Progressing',
  lifecycleState: 'Progressing',
  message: 'Waiting for analysis',
  desiredReplicas: 2,
  image: 'payments:v2',
  strategy: 'CANARY' as const,
  steps: [{ weight: 25, pauseSeconds: 30 }],
  status: { readyReplicas: 2, replicas: 2, updatedReplicas: 1, conditions: [] },
};

const loadApplications = vi.fn();
const setSelectedId = vi.fn();
const loadRollout = vi.fn();
const setRollout = vi.fn();
const setRolloutMissing = vi.fn();

function configureHooks() {
  vi.mocked(useApplications).mockReturnValue({
    applications: [application],
    setApplications: vi.fn(),
    selectedId: 'app-1',
    setSelectedId,
    loading: false,
    error: '',
    setError: vi.fn(),
    loadApplications,
  });
  vi.mocked(useRollout).mockReturnValue({
    rollout,
    setRollout,
    history: [],
    setHistory: vi.fn(),
    rolloutMissing: false,
    setRolloutMissing,
    refreshing: false,
    setRefreshing: vi.fn(),
    error: '',
    setError: vi.fn(),
    loadRollout,
  });
}

describe('application dashboard flows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    configureHooks();
    vi.mocked(api.registerApplication).mockResolvedValue(application);
    vi.mocked(api.action).mockResolvedValue(rollout);
    loadApplications.mockResolvedValue([application]);
    loadRollout.mockResolvedValue(undefined);
  });

  it('registers an application through the dashboard form', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /register application/i }));

    fireEvent.change(screen.getByLabelText('Application name'), { target: { value: 'payments' } });
    fireEvent.change(screen.getByLabelText('Kubernetes namespace'), {
      target: { value: 'production' },
    });
    fireEvent.change(screen.getByLabelText('Target Rollout name'), {
      target: { value: 'payments' },
    });
    fireEvent.click(screen.getAllByRole('button', { name: /register application/i })[1]);

    await waitFor(() =>
      expect(api.registerApplication).toHaveBeenCalledWith({
        name: 'payments',
        namespace: 'production',
        targetDeployment: 'payments',
      }),
    );
    expect(loadApplications).toHaveBeenCalledWith(false);
    expect(setSelectedId).toHaveBeenCalledWith('app-1');
    expect(await screen.findByText('Application registered')).toBeInTheDocument();
  });

  it('sends rollout control actions and refreshes the selected rollout', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /pause/i }));

    await waitFor(() => expect(api.action).toHaveBeenCalledWith('app-1', 'pause'));
    expect(setRollout).toHaveBeenCalledWith(rollout);
    expect(loadRollout).toHaveBeenCalledWith('app-1', true);
    expect(await screen.findByText('Pause command sent to Argo Rollouts')).toBeInTheDocument();
  });
});
