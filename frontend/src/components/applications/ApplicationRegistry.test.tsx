import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ApplicationRegistry } from './ApplicationRegistry';
import type { Application } from '../../types';

const applications: Application[] = [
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

describe('ApplicationRegistry', () => {
  it('renders registered applications and marks the selected application', () => {
    render(
      <ApplicationRegistry
        applications={applications}
        selectedId="app-1"
        rollout={null}
        onSelect={vi.fn()}
        onRegister={vi.fn()}
      />,
    );

    expect(screen.getByText('payments')).toBeInTheDocument();
    expect(screen.getByText('catalog')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /payments/ })).toHaveClass('selected');
  });

  it('notifies the parent when another application is selected', () => {
    const onSelect = vi.fn();
    render(
      <ApplicationRegistry
        applications={applications}
        selectedId="app-1"
        rollout={null}
        onSelect={onSelect}
        onRegister={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /catalog/ }));
    expect(onSelect).toHaveBeenCalledWith('app-2');
  });

  it('offers registration when the registry is empty', () => {
    const onRegister = vi.fn();
    render(
      <ApplicationRegistry
        applications={[]}
        selectedId=""
        rollout={null}
        onSelect={vi.fn()}
        onRegister={onRegister}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /add first application/i }));
    expect(onRegister).toHaveBeenCalledOnce();
  });
});
