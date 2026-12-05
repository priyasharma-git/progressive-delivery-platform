import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import type { Application } from '../types';

export function useApplications() {
  const [applications, setApplications] = useState<Application[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadApplications = useCallback(async (keepSelection = true) => {
    try {
      const rows = await api.applications();
      if (!Array.isArray(rows)) {
        throw new Error('Unable to connect to the API');
      }
      setApplications(rows);
      setSelectedId((current) =>
        keepSelection && current && rows.some((row) => row.id === current)
          ? current
          : rows[0]?.id || '',
      );
      setError('');
      return rows;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to connect to the API';
      setError(message);
      return [];
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadApplications(false);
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
