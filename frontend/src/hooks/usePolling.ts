import { useEffect } from 'react';

export function usePolling(callback: () => void, enabled: boolean, intervalMs = 5000): void {
  useEffect(() => {
    if (!enabled) return;
    const timer = window.setInterval(callback, intervalMs);
    return () => window.clearInterval(timer);
  }, [callback, enabled, intervalMs]);
}
