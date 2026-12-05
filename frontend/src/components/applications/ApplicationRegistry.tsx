import { ArrowDownRight, Box, Plus, Server } from 'lucide-react';
import type { Application, Rollout } from '../../types';
import { phaseTone } from '../../utils/rollout';

interface Props {
  applications: Application[];
  selectedId: string;
  rollout: Rollout | null;
  onSelect: (id: string) => void;
  onRegister: () => void;
}

export function ApplicationRegistry({
  applications,
  selectedId,
  rollout,
  onSelect,
  onRegister,
}: Props) {
  return (
    <div className="panel application-panel">
      <div className="panel-heading">
        <div>
          <h2>Application registry</h2>
          <p>Registered workloads connected to this control plane</p>
        </div>
        <span className="subtle-count">{applications.length} TOTAL</span>
      </div>
      {applications.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">
            <Box size={22} />
          </div>
          <strong>No applications yet</strong>
          <p>Register a Kubernetes workload to start managing its delivery lifecycle.</p>
          <button className="secondary-button" onClick={onRegister}>
            <Plus size={15} /> Add first application
          </button>
        </div>
      ) : (
        <div className="application-list">
          {applications.map((application) => (
            <button
              key={application.id}
              className={
                application.id === selectedId ? 'application-row selected' : 'application-row'
              }
              onClick={() => onSelect(application.id)}
            >
              <div className="app-icon">
                <Server size={17} />
              </div>
              <div className="app-info">
                <strong>{application.name}</strong>
                <small>
                  {application.namespace} <span>·</span> {application.targetDeployment}
                </small>
              </div>
              <span className="app-row-phase">
                <i
                  className={
                    application.id === selectedId && rollout
                      ? `phase-dot ${phaseTone(rollout.lifecycleState || rollout.phase)}`
                      : 'phase-dot neutral'
                  }
                />
                {application.id === selectedId && rollout
                  ? rollout.lifecycleState || rollout.phase
                  : 'View'}
              </span>
              <ArrowDownRight size={15} className="row-arrow" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
