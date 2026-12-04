import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import type { Application } from '../types';

export function useApplications() {
  const [applications, setApplications] = useState<Application[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadApplications = useCallback(async (keepSelection = true) => {
    const rows = await api.applications();
    setApplications(rows);
    setSelectedId((current) =>
      keepSelection && current && rows.some((row) => row.id === current)
        ? current
        : rows[0]?.id || '',
    );
    return rows;
  }, []);

  useEffect(() => {
    loadApplications(false)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to connect to the API'))
      .finally(() => setLoading(false));
  }, [loadApplications]);

  return {
    applications,
    setApplications,
    selectedId,
    setSelectedId,
    loading,
    error,
    setError,
    loadApplications,
  };
}
