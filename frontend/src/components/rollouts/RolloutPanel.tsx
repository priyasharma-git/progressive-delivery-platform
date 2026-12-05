import {
  Activity,
  AlertCircle,
  Check,
  GitBranch,
  LoaderCircle,
  Plus,
  Rocket,
  RefreshCw,
  X,
} from 'lucide-react';
import type { Rollout } from '../../types';
import { numberValue, phaseTone, textValue } from '../../utils/rollout';

interface Props {
  rollout: Rollout | null;
  missing: boolean;
  selectedName?: string;
  selectedNamespace?: string;
  strategy: string;
  fallbackStepCount: number;
  refreshing: boolean;
  busy: string;
  onRefresh: () => void;
  onCreate: () => void;
  onEdit: () => void;
  onAction: (action: 'pause' | 'resume' | 'promote' | 'promote/full' | 'abort' | 'retry') => void;
}

export function RolloutPanel({
  rollout,
  missing,
  selectedName,
  selectedNamespace,
  strategy,
  fallbackStepCount,
  refreshing,
  busy,
  onRefresh,
  onCreate,
  onEdit,
  onAction,
}: Props) {
  const status = rollout?.status || {};
  const conditions = Array.isArray(status.conditions)
    ? (status.conditions as Array<Record<string, unknown>>)
    : [];
  const phase = rollout?.lifecycleState || rollout?.phase || 'Unknown';
  const aborted =
    phase.toLowerCase() === 'aborted' ||
    status.abort === true ||
    (status.abort !== false && conditions.some((c) => c.reason === 'RolloutAborted'));
  const steps =
    (rollout?.strategy || strategy) === 'CANARY' ? rollout?.steps?.length || fallbackStepCount : 0;
  const logicalStep = steps
    ? Math.min(steps, Math.floor(numberValue(status.currentStepIndex) / 2) + 1)
    : 0;
  const healthy = phase.toLowerCase() === 'healthy';
  const pauses = Array.isArray(status.pauseConditions) ? status.pauseConditions : [];
  const finalPause =
    pauses.length > 0 && steps > 0 && numberValue(status.currentStepIndex) >= steps * 2 - 1;
  const progress = healthy
    ? 100
    : steps
      ? Math.min(96, Math.round((logicalStep / steps) * 100))
      : 0;
  const ready = numberValue(status.readyReplicas);
  const replicas = rollout?.desiredReplicas ?? numberValue(status.replicas);
  const updated = numberValue(status.updatedReplicas);
  const isCanary = (rollout?.strategy || strategy) === 'CANARY';

  return (
    <div className="panel rollout-panel">
      <div className="panel-heading">
        <div>
          <h2>Rollout overview</h2>
          <p>
            {selectedName
              ? `${selectedName} · ${selectedNamespace}`
              : 'Select an application to inspect its rollout'}
          </p>
        </div>
        <button className="icon-button small" onClick={onRefresh} title="Refresh rollout">
          <RefreshCw size={15} className={refreshing ? 'spin' : ''} />
        </button>
      </div>
      {!selectedName ? (
        <div className="empty-state compact">
          <GitBranch size={21} />
          <strong>Nothing selected</strong>
          <p>Choose an application from the registry.</p>
        </div>
      ) : missing ? (
        <div className="empty-state compact">
          <Rocket size={21} />
          <strong>No rollout found</strong>
          <p>This application is registered, but no Argo Rollout exists yet.</p>
          <button className="primary-button" onClick={onCreate}>
            <Plus size={15} /> Create rollout
          </button>
        </div>
      ) : !rollout ? (
        <div className="empty-state compact">
          <LoaderCircle size={21} className="spin" />
          <strong>Loading rollout state</strong>
          <p>Reading the current resource from Kubernetes.</p>
        </div>
      ) : (
        <>
          <div className="rollout-identity">
            <div className="rollout-symbol">
              <GitBranch size={18} />
            </div>
            <div>
              <strong>{rollout.name}</strong>
              <small>
                <span className="mono">{rollout.namespace}</span>{' '}
                <span className="divider-dot">/</span> Argo Rollout{' '}
                <span className="divider-dot">/</span> {isCanary ? 'Canary' : 'Blue-green'}
              </small>
            </div>
            <span className={`phase-pill ${phaseTone(phase)}`}>
              <i />
              {phase}
            </span>
          </div>
          <div className="progress-block">
            <div className="progress-label">
              <span>ROLLOUT PROGRESSION</span>
              <strong>
                {aborted && steps
                  ? `Aborted at step ${logicalStep}/${steps}`
                  : isCanary
                    ? logicalStep
                    : healthy
                      ? 'Complete'
                      : '—'}{' '}
                <small>{!aborted && isCanary ? `/ ${steps} steps` : ''}</small>
              </strong>
            </div>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${progress}%` }} />
            </div>
            <div className="progress-foot">
              {aborted ? (
                <>
                  <span>
                    Serving revision <b>{textValue(status.stableRS)}</b>
                  </span>
                  <span>
                    Aborted revision <b>{textValue(status.currentPodHash)}</b>
                  </span>
                </>
              ) : (
                <>
                  <span>
                    Candidate revision <b>{textValue(status.currentPodHash)}</b>
                  </span>
                  <span>
                    Stable revision <b>{textValue(status.stableRS)}</b>
                  </span>
                </>
              )}
            </div>
            {finalPause && (
              <div className="promotion-hint">
                <strong>All traffic steps reached.</strong>
                <span>
                  The new revision is receiving 100% of traffic. Promote it to make it the stable
                  version.
                </span>
              </div>
            )}
          </div>
          <div className="replica-grid">
            <div>
              <small>DESIRED</small>
              <strong>{replicas}</strong>
            </div>
            <div>
              <small>READY (TOTAL)</small>
              <strong>{ready}</strong>
            </div>
            <div>
              <small>UPDATED</small>
              <strong>{updated}</strong>
            </div>
          </div>
          <div className="replica-note">
            Ready counts include pods from both stable and canary revisions during a rollout.
          </div>
          <div className="rollout-message">
            <div className="message-icon">
              <Activity size={15} />
            </div>
            <div>
              <small>CONTROLLER MESSAGE</small>
              <p>{rollout.message || 'Waiting for Argo Rollouts to report a message.'}</p>
            </div>
          </div>
          <div className="rollout-actions">
            <div className="action-label">ROLLOUT CONTROLS</div>
            <div className="action-grid">
              <button
                className="secondary-button"
                disabled={!!busy || aborted}
                onClick={() => onAction('pause')}
              >
                Ⅱ Pause
              </button>
              <button
                className="secondary-button"
                disabled={!!busy || aborted}
                onClick={() => onAction('resume')}
              >
                Resume
              </button>
              <button
                className="secondary-button"
                disabled={!!busy || aborted}
                onClick={() => onAction('promote')}
              >
                Promote step
              </button>
              <button
                className={finalPause ? 'primary-button' : 'secondary-button'}
                disabled={!!busy || aborted}
                onClick={() => onAction('promote/full')}
              >
                <Rocket size={15} /> {finalPause ? 'Promote to stable' : 'Promote full'}
              </button>
              <button
                className="danger-button"
                disabled={!!busy || aborted}
                onClick={() => onAction('abort')}
              >
                <X size={15} /> Abort rollout
              </button>
              {aborted && (
                <button
                  className="primary-button"
                  disabled={!!busy}
                  onClick={() => onAction('retry')}
                >
                  <RefreshCw size={15} /> Retry rollout
                </button>
              )}
              <button className="secondary-button" disabled={!!busy} onClick={onEdit}>
                <GitBranch size={15} /> Edit plan
              </button>
            </div>
            {busy && (
              <div className="busy-note">
                <LoaderCircle size={13} className="spin" /> Sending {busy.replace('/', ' ')}{' '}
                command…
              </div>
            )}
          </div>
          <div className="conditions-section">
            <div className="action-label">
              LATEST CONDITIONS <span>{conditions.length}</span>
            </div>
            {conditions.length === 0 ? (
              <p className="no-conditions">No conditions reported yet.</p>
            ) : (
              conditions
                .slice(-3)
                .reverse()
                .map((condition, index) => (
                  <div className="condition-row" key={String(condition.type || index)}>
                    <span
                      className={
                        String(condition.status) === 'True'
                          ? 'condition-check good'
                          : 'condition-check'
                      }
                    >
                      {String(condition.status) === 'True' ? (
                        <Check size={11} />
                      ) : (
                        <AlertCircle size={11} />
                      )}
                    </span>
                    <div>
                      <strong>{textValue(condition.type)}</strong>
                      <small>
                        {textValue(condition.reason)} · {textValue(condition.message)}
                      </small>
                    </div>
                    <time>{String(condition.status || '—')}</time>
                  </div>
                ))
            )}
          </div>
        </>
      )}
    </div>
  );
}
