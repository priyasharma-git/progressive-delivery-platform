import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, Check, Plus, X, Cloud } from 'lucide-react';
import type { FormEvent } from 'react';
import { api } from './api';
import type { RolloutPlan, RolloutAction } from './types';
import { usePolling } from './hooks/usePolling';
import { useApplications } from './hooks/useApplications';
import { useRollout } from './hooks/useRollout';
import { AppShell } from './components/layout/AppShell';
import { LoadingScreen } from './components/common/LoadingScreen';
import { ApplicationRegistry } from './components/applications/ApplicationRegistry';
import { ApplicationForm } from './components/forms/ApplicationForm';
import { RolloutPlanForm } from './components/forms/RolloutPlanForm';
import { SummaryGrid } from './components/applications/SummaryGrid';
import { RolloutPanel } from './components/rollouts/RolloutPanel';
import { HistoryPanel } from './components/history/HistoryPanel';
import { numberValue } from './utils/rollout';

const DEFAULT_PLAN: RolloutPlan = {
  image: 'nginx:1.31-alpine',
  replicas: 2,
  strategy: 'CANARY',
  steps: [
    { weight: 25, pauseSeconds: 30 },
    { weight: 50, pauseSeconds: 60 },
    { weight: 100, pauseSeconds: 30 },
  ],
};

function App() {
  const apps = useApplications();
  const { loadApplications, selectedId } = apps;
  const selected = useMemo(
    () => apps.applications.find((item) => item.id === selectedId) || null,
    [apps.applications, selectedId],
  );
  const live = useRollout(selectedId);
  const { loadRollout } = live;
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showAppForm, setShowAppForm] = useState(false);
  const [showPlanForm, setShowPlanForm] = useState(false);
  const [appForm, setAppForm] = useState({
    name: '',
    namespace: 'production',
    targetDeployment: '',
  });
  const [plan, setPlan] = useState<RolloutPlan>(DEFAULT_PLAN);

  const refresh = useCallback(async () => {
    setError('');
    try {
      await loadApplications();
      if (selectedId) await loadRollout(selectedId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to refresh control plane');
    }
  }, [loadApplications, selectedId, loadRollout]);

  const pollRollout = useCallback(() => {
    void loadRollout(selectedId, true);
  }, [selectedId, loadRollout]);
  usePolling(pollRollout, !!selectedId);

  useEffect(() => {
    if (apps.error) setError(apps.error);
  }, [apps.error]);

  useEffect(() => {
    if (live.error) setError(live.error);
  }, [live.error]);

  const status = live.rollout?.status || {};
  const ready = numberValue(status.readyReplicas);
  const replicas = live.rollout?.desiredReplicas ?? numberValue(status.replicas);
  const phase = live.rollout?.lifecycleState || live.rollout?.phase || 'Unknown';
  const conditions = Array.isArray(status.conditions)
    ? (status.conditions as Array<Record<string, unknown>>)
    : [];
  const isAborted =
    phase.toLowerCase() === 'aborted' ||
    status.abort === true ||
    (status.abort !== false &&
      conditions.some((condition) => condition.reason === 'RolloutAborted'));

  const registerApplication = async (event: FormEvent) => {
    event.preventDefault();
    setBusy('register');
    setError('');
    try {
      const created = await api.registerApplication(appForm);
      await apps.loadApplications(false);
      apps.setSelectedId(created.id);
      setAppForm({ name: '', namespace: 'production', targetDeployment: '' });
      setShowAppForm(false);
      setNotice('Application registered');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not register application');
    } finally {
      setBusy('');
    }
  };

  const savePlan = async (event: FormEvent) => {
    event.preventDefault();
    if (!selected) return;
    setBusy('plan');
    setError('');
    try {
      const saved = live.rolloutMissing
        ? await api.createRollout(selected.id, plan)
        : await api.updateRollout(selected.id, plan);
      live.setRollout(saved);
      live.setRolloutMissing(false);
      setShowPlanForm(false);
      setNotice(live.rolloutMissing ? 'Rollout created' : 'Rollout configuration updated');
      await live.loadRollout(selected.id, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save rollout plan');
    } finally {
      setBusy('');
    }
  };

  const openPlanForm = async () => {
    if (!selected) return;
    setError('');
    try {
      const [saved, current] = await Promise.all([
        api.getRolloutConfiguration(selected.id),
        live.rolloutMissing ? Promise.resolve(null) : api.getRollout(selected.id),
      ]);
      const liveSteps = current?.steps || [];
      const steps = liveSteps.length ? liveSteps : saved?.steps || [];
      setPlan({
        image:
          current?.lifecycleState === 'ABORTED'
            ? current.stableImage || ''
            : current?.image || saved?.image || '',
        replicas: current?.desiredReplicas || saved?.replicas || 2,
        strategy: current?.strategy || saved?.strategy || 'CANARY',
        steps: steps.length ? steps : DEFAULT_PLAN.steps,
      });
      setShowPlanForm(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load rollout configuration');
    }
  };

  const runAction = async (action: RolloutAction) => {
    if (!selected) return;
    if (
      action === 'abort' &&
      !window.confirm('Abort this rollout and return to the stable revision?')
    )
      return;
    const labels: Record<RolloutAction, string> = {
      pause: 'Pause',
      resume: 'Resume',
      promote: 'Promote',
      'promote/full': 'Promote full',
      abort: 'Abort',
      retry: 'Retry',
    };
    setBusy(action);
    setError('');
    try {
      live.setRollout(await api.action(selected.id, action));
      setNotice(`${labels[action]} command sent to Argo Rollouts`);
      await live.loadRollout(selected.id, true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : `Could not ${labels[action].toLowerCase()} rollout`,
      );
    } finally {
      setBusy('');
    }
  };

  const updateStep = (index: number, key: 'weight' | 'pauseSeconds', value: number) =>
    setPlan((current) => ({
      ...current,
      steps: current.steps.map((step, i) => (i === index ? { ...step, [key]: value } : step)),
    }));

  if (apps.loading) return <LoadingScreen />;

  return (
    <AppShell applicationCount={apps.applications.length} onRefreshActivity={() => void refresh()}>
      <div className="page-content">
        <section className="page-heading">
          <div>
            <div className="eyebrow">
              <span className="eyebrow-line" /> DELIVERY CONTROL
            </div>
            <h1>Applications</h1>
            <p>Manage progressive deployments and observe rollout health across your workloads.</p>
          </div>
          <button className="primary-button" onClick={() => setShowAppForm(true)}>
            <Plus size={16} /> Register application
          </button>
        </section>
        {error && (
          <div className="alert error-alert">
            <AlertCircle size={17} />
            <span>{error}</span>
            <button onClick={() => setError('')}>
              <X size={15} />
            </button>
          </div>
        )}
        {notice && (
          <div className="alert success-alert">
            <Check size={16} />
            <span>{notice}</span>
            <button onClick={() => setNotice('')}>
              <X size={15} />
            </button>
          </div>
        )}
        <SummaryGrid
          applicationCount={apps.applications.length}
          hasRollout={!!live.rollout}
          ready={ready}
          replicas={replicas}
          phase={phase}
        />
        <section className="content-grid">
          <ApplicationRegistry
            applications={apps.applications}
            selectedId={apps.selectedId}
            rollout={live.rollout}
            onSelect={apps.setSelectedId}
            onRegister={() => setShowAppForm(true)}
          />
          <RolloutPanel
            rollout={live.rollout}
            missing={live.rolloutMissing}
            selectedName={selected?.name}
            selectedNamespace={selected?.namespace}
            strategy={plan.strategy}
            fallbackStepCount={plan.steps.length}
            refreshing={live.refreshing}
            busy={busy}
            onRefresh={() => apps.selectedId && void live.loadRollout(apps.selectedId)}
            onCreate={() => void openPlanForm()}
            onEdit={() => void openPlanForm()}
            onAction={(action) => void runAction(action)}
          />
        </section>
        <HistoryPanel selected={!!selected} history={live.history} />
        <section className="bottom-strip">
          <div className="bottom-icon">
            <Cloud size={17} />
          </div>
          <div>
            <strong>Argo Rollouts is the deployment engine</strong>
            <p>
              This control plane submits commands and reads runtime state from Kubernetes. It does
              not implement its own rollout controller.
            </p>
          </div>
          <div className="bottom-meta">
            <span>
              <span className="live-dot" /> AUTO-REFRESH
            </span>
            <small>Every 5 seconds</small>
          </div>
        </section>
      </div>

      {showAppForm && (
        <ApplicationForm
          values={appForm}
          busy={busy === 'register'}
          onChange={setAppForm}
          onSubmit={registerApplication}
          onClose={() => setShowAppForm(false)}
        />
      )}
      {showPlanForm && selected && (
        <RolloutPlanForm
          plan={plan}
          busy={busy === 'plan'}
          isMissing={live.rolloutMissing}
          isAborted={isAborted}
          onChange={setPlan}
          onStepChange={updateStep}
          onSubmit={savePlan}
          onClose={() => setShowPlanForm(false)}
        />
      )}
    </AppShell>
  );
}

export default App;
