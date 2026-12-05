import { Activity, Layers3, Rocket, ShieldCheck } from 'lucide-react';

interface Props {
  applicationCount: number;
  hasRollout: boolean;
  ready: number;
  replicas: number;
  phase: string;
}

export function SummaryGrid({ applicationCount, hasRollout, ready, replicas, phase }: Props) {
  return (
    <section className="summary-grid">
      <div className="summary-card">
        <div className="summary-icon purple">
          <Layers3 size={17} />
        </div>
        <div className="summary-label">REGISTERED APPS</div>
        <strong>{applicationCount.toString().padStart(2, '0')}</strong>
        <small>In this workspace</small>
      </div>
      <div className="summary-card">
        <div className="summary-icon blue">
          <Rocket size={17} />
        </div>
        <div className="summary-label">ACTIVE ROLLOUT</div>
        <strong>{hasRollout ? 1 : 0}</strong>
        <small>{hasRollout ? 'Selected application' : 'No rollout detected'}</small>
      </div>
      <div className="summary-card">
        <div className="summary-icon green">
          <ShieldCheck size={17} />
        </div>
        <div className="summary-label">READY PODS (ALL REVISIONS)</div>
        <strong>{ready}</strong>
        <small>{hasRollout ? `Desired target: ${replicas}` : 'Awaiting workload'}</small>
      </div>
      <div className="summary-card">
        <div className="summary-icon amber">
          <Activity size={17} />
        </div>
        <div className="summary-label">ROLLOUT PHASE</div>
        <strong className="phase-summary">{hasRollout ? phase : '—'}</strong>
        <small>{hasRollout ? 'Live Argo Rollouts status' : 'Select an application'}</small>
      </div>
    </section>
  );
}
