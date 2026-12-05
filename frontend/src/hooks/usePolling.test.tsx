import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { usePolling } from './usePolling';

describe('usePolling', () => {
  afterEach(() => vi.useRealTimers());

  it('polls at the configured interval while enabled', () => {
    vi.useFakeTimers();
    const callback = vi.fn();
    renderHook(() => usePolling(callback, true, 1000));

    act(() => vi.advanceTimersByTime(3000));
    expect(callback).toHaveBeenCalledTimes(3);
  });

  it('does not poll when disabled and clears an enabled timer on unmount', () => {
    vi.useFakeTimers();
    const callback = vi.fn();
    const disabled = renderHook(() => usePolling(callback, false, 1000));

    act(() => vi.advanceTimersByTime(3000));
    expect(callback).not.toHaveBeenCalled();
    disabled.unmount();

    const enabled = renderHook(() => usePolling(callback, true, 1000));
    enabled.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
