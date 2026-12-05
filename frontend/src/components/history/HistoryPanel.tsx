import { Activity } from 'lucide-react';
import type { RolloutHistoryEntry } from '../../types';

interface Props {
  selected: boolean;
  history: RolloutHistoryEntry[];
}

export function HistoryPanel({ selected, history }: Props) {
  return (
    <section className="panel history-panel">
      <div className="panel-heading">
        <div>
          <h2>Rollout history</h2>
          <p>Persisted control-plane actions for the selected application</p>
        </div>
        <span className="subtle-count">{history.length} EVENTS</span>
      </div>
      {!selected ? (
        <p className="no-conditions">Select an application to view its history.</p>
      ) : history.length === 0 ? (
        <p className="no-conditions">No recorded rollout actions yet.</p>
      ) : (
        <div className="conditions-section">
          {history.map((entry) => (
            <div className="condition-row" key={entry.id}>
              <span className="condition-check good">
                <Activity size={11} />
              </span>
              <div>
                <strong>
                  {entry.action} · {entry.phase || 'submitted'}
                </strong>
                <small>{entry.message || entry.rolloutName + ' / ' + entry.namespace}</small>
              </div>
              <time>{new Date(entry.occurredAt).toLocaleString()}</time>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
