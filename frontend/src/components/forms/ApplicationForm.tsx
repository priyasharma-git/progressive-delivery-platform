import type { FormEvent } from 'react';
import { Plus, X } from 'lucide-react';

export interface ApplicationFormValues {
  name: string;
  namespace: string;
  targetDeployment: string;
}

interface Props {
  values: ApplicationFormValues;
  busy: boolean;
  onChange: (values: ApplicationFormValues) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onClose: () => void;
}

export function ApplicationForm({ values, busy, onChange, onSubmit, onClose }: Props) {
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <form className="modal" onSubmit={onSubmit}>
        <div className="modal-heading">
          <div>
            <span className="eyebrow">APPLICATION REGISTRY</span>
            <h2>Register an application</h2>
            <p>Connect a workload by its Kubernetes namespace and Rollout name.</p>
          </div>
          <button type="button" className="icon-button" onClick={onClose}>
            <X size={17} />
          </button>
        </div>
        <label>
          Application name
          <input
            required
            pattern="[a-z0-9]([-a-z0-9]*[a-z0-9])?"
            value={values.name}
            onChange={(e) => onChange({ ...values, name: e.target.value })}
            placeholder="payments-service"
          />
        </label>
        <label>
          Kubernetes namespace
          <input
            required
            pattern="[a-z0-9]([-a-z0-9]*[a-z0-9])?"
            value={values.namespace}
            onChange={(e) => onChange({ ...values, namespace: e.target.value })}
            placeholder="production"
          />
        </label>
        <label>
          Target Rollout name
          <input
            required
            pattern="[a-z0-9]([-a-z0-9]*[a-z0-9])?"
            value={values.targetDeployment}
            onChange={(e) => onChange({ ...values, targetDeployment: e.target.value })}
            placeholder="payments"
          />
        </label>
        <div className="modal-actions">
          <button type="button" className="secondary-button" onClick={onClose}>
            Cancel
          </button>
          <button className="primary-button" disabled={busy}>
            {busy ? (
              'Registering…'
            ) : (
              <>
                <Plus size={15} /> Register application
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
