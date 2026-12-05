import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RolloutPanel } from './RolloutPanel';
import type { Rollout } from '../../types';

const rollout: Rollout = {
  name: 'payments',
  namespace: 'production',
  phase: 'Progressing',
  lifecycleState: 'Progressing',
  message: 'Waiting for analysis',
  desiredReplicas: 3,
  image: 'payments:v2',
  stableImage: 'payments:v1',
  strategy: 'CANARY',
  steps: [
    { weight: 25, pauseSeconds: 30 },
    { weight: 50, pauseSeconds: 30 },
    { weight: 100, pauseSeconds: 30 },
  ],
  status: {
    readyReplicas: 3,
    replicas: 3,
    updatedReplicas: 1,
    currentStepIndex: 2,
    stableRS: 'hash-v1',
    currentPodHash: 'hash-v2',
    conditions: [],
  },
};

const baseProps = {
  rollout,
  missing: false,
  selectedName: 'Payments',
  selectedNamespace: 'production',
  strategy: 'CANARY',
  fallbackStepCount: 3,
  refreshing: false,
  busy: '',
  onRefresh: vi.fn(),
  onCreate: vi.fn(),
  onEdit: vi.fn(),
  onAction: vi.fn(),
};

describe('RolloutPanel', () => {
  it('shows rollout state and replica counts', () => {
    render(<RolloutPanel {...baseProps} />);
    expect(screen.getByText('payments')).toBeInTheDocument();
    expect(screen.getByText('Waiting for analysis')).toBeInTheDocument();
    expect(screen.getByText('READY (TOTAL)')).toBeInTheDocument();
    expect(screen.getByText('hash-v1')).toBeInTheDocument();
  });

  it('sends pause, promote, and abort commands from their controls', () => {
    const onAction = vi.fn();
    render(<RolloutPanel {...baseProps} onAction={onAction} />);

    fireEvent.click(screen.getByRole('button', { name: /pause/i }));
    fireEvent.click(screen.getByRole('button', { name: /promote step/i }));
    fireEvent.click(screen.getByRole('button', { name: /abort rollout/i }));

    expect(onAction).toHaveBeenNthCalledWith(1, 'pause');
    expect(onAction).toHaveBeenNthCalledWith(2, 'promote');
    expect(onAction).toHaveBeenNthCalledWith(3, 'abort');
  });

  it('offers retry and disables other rollout actions after abort', () => {
    const aborted = { ...rollout, phase: 'Aborted', lifecycleState: 'Aborted' };
    const onAction = vi.fn();
    render(<RolloutPanel {...baseProps} rollout={aborted} onAction={onAction} />);

    expect(screen.getByRole('button', { name: /retry rollout/i })).toBeEnabled();
    expect(screen.getByRole('button', { name: /pause/i })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: /retry rollout/i }));
    expect(onAction).toHaveBeenCalledWith('retry');
  });

  it('offers rollout creation when no Argo Rollout exists', () => {
    const onCreate = vi.fn();
    render(<RolloutPanel {...baseProps} rollout={null} missing onCreate={onCreate} />);
    fireEvent.click(screen.getByRole('button', { name: /create rollout/i }));
    expect(onCreate).toHaveBeenCalledOnce();
  });
});
