import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RolloutPlanForm } from './RolloutPlanForm';
import type { RolloutPlan } from '../../types';

const plan: RolloutPlan = {
  image: 'nginx:1.31-alpine',
  replicas: 2,
  strategy: 'CANARY',
  steps: [
    { weight: 25, pauseSeconds: 30 },
    { weight: 100, pauseSeconds: 60 },
  ],
};

describe('RolloutPlanForm', () => {
  it('renders the canary plan and its configured steps', () => {
    render(
      <RolloutPlanForm
        plan={plan}
        busy={false}
        isMissing
        onChange={vi.fn()}
        onStepChange={vi.fn()}
        onSubmit={vi.fn()}
        onClose={vi.fn()}
        isAborted={false}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Create rollout' })).toBeInTheDocument();
    expect(screen.getByLabelText('Container image')).toHaveValue('nginx:1.31-alpine');
    expect(screen.getAllByLabelText('Weight (%)')).toHaveLength(2);
    expect(screen.getByText('Canary steps', { selector: 'strong' })).toBeInTheDocument();
  });

  it('switches to blue-green and hides canary step controls', () => {
    const onChange = vi.fn();
    const props = {
      busy: false,
      isMissing: true,
      onChange,
      onStepChange: vi.fn(),
      onSubmit: vi.fn(),
      onClose: vi.fn(),
      isAborted: false,
    };
    const { rerender } = render(<RolloutPlanForm plan={plan} {...props} />);

    fireEvent.change(screen.getByLabelText('Deployment strategy'), {
      target: { value: 'BLUE_GREEN' },
    });
    const blueGreenPlan = { ...plan, strategy: 'BLUE_GREEN' as const };
    expect(onChange).toHaveBeenCalledWith(blueGreenPlan);

    rerender(<RolloutPlanForm plan={blueGreenPlan} {...props} />);
    expect(screen.queryByText('Canary steps')).not.toBeInTheDocument();
  });

  it('adds a new canary step while retaining the final 100 percent step', () => {
    const onChange = vi.fn();
    render(
      <RolloutPlanForm
        plan={plan}
        busy={false}
        isMissing
        onChange={onChange}
        onStepChange={vi.fn()}
        onSubmit={vi.fn()}
        onClose={vi.fn()}
        isAborted={false}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /add step/i }));
    expect(onChange).toHaveBeenCalledWith({
      ...plan,
      steps: [
        { weight: 25, pauseSeconds: 30 },
        { weight: 35, pauseSeconds: 30 },
        { weight: 100, pauseSeconds: 60 },
      ],
    });
  });

  it('disables submission while a save is in progress', () => {
    render(
      <RolloutPlanForm
        plan={plan}
        busy
        isMissing
        onChange={vi.fn()}
        onStepChange={vi.fn()}
        onSubmit={vi.fn()}
        onClose={vi.fn()}
        isAborted={false}
      />,
    );
    expect(screen.getByRole('button', { name: /saving/i })).toBeDisabled();
  });
});
