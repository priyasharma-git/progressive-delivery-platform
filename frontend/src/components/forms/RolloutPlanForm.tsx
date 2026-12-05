import type { FormEvent } from 'react';
import { AlertCircle, Check, Plus, X } from 'lucide-react';
import type { RolloutPlan } from '../../types';

interface Props {
  plan: RolloutPlan;
  busy: boolean;
  isMissing: boolean;
  isAborted: boolean;
  onChange: (plan: RolloutPlan) => void;
  onStepChange: (index: number, key: 'weight' | 'pauseSeconds', value: number) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onClose: () => void;
}

export function RolloutPlanForm({
  plan,
  busy,
  isMissing,
  isAborted,
  onChange,
  onStepChange,
  onSubmit,
  onClose,
}: Props) {
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <form className="modal wide-modal" onSubmit={onSubmit}>
        <div className="modal-heading">
          <div>
            <span className="eyebrow">ROLLOUT CONFIGURATION</span>
            <h2>{isMissing ? 'Create rollout' : 'Update rollout plan'}</h2>
            <p>
              {isAborted
                ? 'The image is prefilled from the stable ReplicaSet because the last rollout was aborted.'
                : 'Values are loaded from the live Argo Rollout. Saved configuration is used only when live fields are unavailable.'}
            </p>
          </div>
          <button type="button" className="icon-button" onClick={onClose}>
            <X size={17} />
          </button>
        </div>
        <label>
          Container image
          <input
            required
            value={plan.image}
            onChange={(e) => onChange({ ...plan, image: e.target.value })}
            placeholder="nginx:1.31-alpine"
          />
        </label>
        <label>
          Desired replicas
          <input
            type="number"
            min="1"
            max="10"
            required
            value={plan.replicas}
            onChange={(e) => onChange({ ...plan, replicas: Number(e.target.value) })}
          />
        </label>
        <label>
          Deployment strategy
          <select
            value={plan.strategy}
            onChange={(e) =>
              onChange({ ...plan, strategy: e.target.value as RolloutPlan['strategy'] })
            }
          >
            <option value="CANARY">Canary — gradual traffic shift</option>
            <option value="BLUE_GREEN">Blue-green — preview then switch</option>
          </select>
        </label>
        {plan.strategy === 'CANARY' && (
          <>
            <div className="steps-heading">
              <div>
                <strong>Canary steps</strong>
                <small>Weights must increase and the final step must reach 100%.</small>
              </div>
              <button
                type="button"
                className="text-button"
                disabled={plan.steps.length >= 10}
                onClick={() => {
                  const finalStep = plan.steps[plan.steps.length - 1] || {
                    weight: 100,
                    pauseSeconds: 30,
                  };
                  const previousStep =
                    plan.steps.length > 1
                      ? plan.steps[plan.steps.length - 2]
                      : plan.steps[plan.steps.length - 1];
                  const weight = Math.min(99, (previousStep?.weight || 0) + 10);
                  onChange({
                    ...plan,
                    steps: [...plan.steps.slice(0, -1), { weight, pauseSeconds: 30 }, finalStep],
                  });
                }}
              >
                <Plus size={14} /> Add step
              </button>
            </div>
            <div className="step-list">
              {plan.steps.map((step, index) => (
                <div className="step-row" key={index}>
                  <span className="step-index">{String(index + 1).padStart(2, '0')}</span>
                  <label>
                    Weight (%)
                    <input
                      type="number"
                      min="1"
                      max="100"
                      required
                      value={step.weight}
                      onChange={(e) => onStepChange(index, 'weight', Number(e.target.value))}
                    />
                  </label>
                  <label>
                    Pause (seconds)
                    <input
                      type="number"
                      min="0"
                      max="3600"
                      required
                      value={step.pauseSeconds}
                      onChange={(e) => onStepChange(index, 'pauseSeconds', Number(e.target.value))}
                    />
                  </label>
                  <button
                    type="button"
                    className="remove-step"
                    disabled={plan.steps.length <= 1}
                    onClick={() =>
                      onChange({ ...plan, steps: plan.steps.filter((_, i) => i !== index) })
                    }
                  >
                    <X size={15} />
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
        <div className="plan-note">
          <AlertCircle size={15} />
          {plan.strategy === 'CANARY'
            ? 'Canary steps configure Traefik HTTP traffic weights. Apply the matching Traefik Services and IngressRoute from deploy/traffic-routing before testing request distribution.'
            : 'Blue-green creates a preview service and waits for an explicit promotion before switching the active service.'}
        </div>
        <div className="modal-actions">
          <button type="button" className="secondary-button" onClick={onClose}>
            Cancel
          </button>
          <button className="primary-button" disabled={busy}>
            {busy ? (
              'Saving…'
            ) : (
              <>
                <Check size={15} /> {isMissing ? 'Create rollout' : 'Save configuration'}
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
