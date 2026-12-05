import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import type { Rollout, RolloutHistoryEntry } from '../types';

export function useRollout(selectedId: string) {
  const [rollout, setRollout] = useState<Rollout | null>(null);
  const [history, setHistory] = useState<RolloutHistoryEntry[]>([]);
  const [rolloutMissing, setRolloutMissing] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadRollout = useCallback(async (id: string, quiet = false) => {
    if (!quiet) setRefreshing(true);
    try {
      const data = await api.getRollout(id);
      setRollout(data);
      setRolloutMissing(false);
      setHistory(await api.getRolloutHistory(id));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to load rollout';
      if (message.includes('404')) {
        setRollout(null);
        setHistory([]);
        setRolloutMissing(true);
      } else setError(message);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    setRollout(null);
    setRolloutMissing(false);
    if (selectedId) void loadRollout(selectedId, true);
  }, [selectedId, loadRollout]);

  return {
    rollout,
    setRollout,
    history,
    setHistory,
    rolloutMissing,
    setRolloutMissing,
    refreshing,
    setRefreshing,
    error,
    setError,
    loadRollout,
  };
}
