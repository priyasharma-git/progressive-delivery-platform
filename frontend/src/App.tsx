import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, Check, Plus, RefreshCw, X, Cloud } from 'lucide-react';
import { api } from './api';
import type { Application, Rollout, RolloutPlan, RolloutAction } from './types';
import { usePolling } from './hooks/usePolling';
import { useApplications } from './hooks/useApplications';
import { useRollout } from './hooks/useRollout';
import { AppShell } from './components/layout/AppShell';
import { LoadingScreen } from './components/common/LoadingScreen';
import { ApplicationRegistry } from './components/applications/ApplicationRegistry';
import { SummaryGrid } from './components/applications/SummaryGrid';
import { RolloutPanel } from './components/rollouts/RolloutPanel';
import { HistoryPanel } from './components/history/HistoryPanel';
import { numberValue } from './utils/rollout';

const DEFAULT_PLAN: RolloutPlan = {
  image: 'nginx:1.31-alpine',
  replicas: 2,
  strategy: 'CANARY',
  steps: [{ weight: 25, pauseSeconds: 30 }, { weight: 50, pauseSeconds: 60 }, { weight: 100, pauseSeconds: 30 }]
};

function App() {
  const apps = useApplications();
  const selected = useMemo(() => apps.applications.find((item) => item.id === apps.selectedId) || null,
    [apps.applications, apps.selectedId]);
  const live = useRollout(apps.selectedId);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showAppForm, setShowAppForm] = useState(false);
  const [showPlanForm, setShowPlanForm] = useState(false);
  const [appForm, setAppForm] = useState({ name: '', namespace: 'production', targetDeployment: '' });
  const [plan, setPlan] = useState<RolloutPlan>(DEFAULT_PLAN);

  const refresh = useCallback(async () => {
    setError('');
    try {
      await apps.loadApplications();
      if (apps.selectedId) await live.loadRollout(apps.selectedId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to refresh control plane');
    }
  }, [apps.loadApplications, apps.selectedId, live.loadRollout]);

  usePolling(() => { void live.loadRollout(apps.selectedId, true); }, !!apps.selectedId);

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
  const isAborted = phase.toLowerCase() === 'aborted' || status.abort === true;

  const registerApplication = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy('register'); setError('');
    try {
      const created = await api.registerApplication(appForm);
      await apps.loadApplications(false);
      apps.setSelectedId(created.id);
      setAppForm({ name: '', namespace: 'production', targetDeployment: '' });
      setShowAppForm(false); setNotice('Application registered');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not register application'); }
    finally { setBusy(''); }
  };

  const savePlan = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selected) return;
    setBusy('plan'); setError('');
    try {
      const saved = live.rolloutMissing ? await api.createRollout(selected.id, plan) : await api.updateRollout(selected.id, plan);
      live.setRollout(saved); live.setRolloutMissing(false); setShowPlanForm(false);
      setNotice(live.rolloutMissing ? 'Rollout created' : 'Rollout configuration updated');
      await live.loadRollout(selected.id, true);
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not save rollout plan'); }
    finally { setBusy(''); }
  };

  const openPlanForm = async () => {
    if (!selected) return;
    setError('');
    try {
      const [saved, current] = await Promise.all([
        api.getRolloutConfiguration(selected.id),
        live.rolloutMissing ? Promise.resolve(null) : api.getRollout(selected.id)
      ]);
      const liveSteps = current?.steps || [];
      const steps = liveSteps.length ? liveSteps : saved?.steps || [];
      setPlan({
        image: current?.lifecycleState === 'ABORTED' ? current.stableImage || '' : current?.image || saved?.image || '',
        replicas: current?.desiredReplicas || saved?.replicas || 2,
        strategy: current?.strategy || saved?.strategy || 'CANARY',
        steps: steps.length ? steps : DEFAULT_PLAN.steps
      });
      setShowPlanForm(true);
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not load rollout configuration'); }
  };

  const runAction = async (action: RolloutAction) => {
    if (!selected) return;
    if (action === 'abort' && !window.confirm('Abort this rollout and return to the stable revision?')) return;
    const labels: Record<RolloutAction, string> = { pause: 'Pause', resume: 'Resume', promote: 'Promote', 'promote/full': 'Promote full', abort: 'Abort', retry: 'Retry' };
    setBusy(action); setError('');
    try {
      live.setRollout(await api.action(selected.id, action));
      setNotice(`${labels[action]} command sent to Argo Rollouts`);
      await live.loadRollout(selected.id, true);
    } catch (err) { setError(err instanceof Error ? err.message : `Could not ${labels[action].toLowerCase()} rollout`); }
    finally { setBusy(''); }
  };

  const updateStep = (index: number, key: 'weight' | 'pauseSeconds', value: number) =>
    setPlan((current) => ({ ...current, steps: current.steps.map((step, i) => i === index ? { ...step, [key]: value } : step) }));

  if (apps.loading) return <LoadingScreen />;

  return <AppShell applicationCount={apps.applications.length} onRefreshActivity={() => apps.selectedId && void live.loadRollout(apps.selectedId)}>
    <div className="page-content">
      <section className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line" /> DELIVERY CONTROL</div><h1>Applications</h1><p>Manage progressive deployments and observe rollout health across your workloads.</p></div>
        <button className="primary-button" onClick={() => setShowAppForm(true)}><Plus size={16} /> Register application</button></section>
      {error && <div className="alert error-alert"><AlertCircle size={17}/><span>{error}</span><button onClick={() => setError('')}><X size={15}/></button></div>}
      {notice && <div className="alert success-alert"><Check size={16}/><span>{notice}</span><button onClick={() => setNotice('')}><X size={15}/></button></div>}
      <SummaryGrid applicationCount={apps.applications.length} hasRollout={!!live.rollout} ready={ready} replicas={replicas} phase={phase}/>
      <section className="content-grid">
        <ApplicationRegistry applications={apps.applications} selectedId={apps.selectedId} rollout={live.rollout}
          onSelect={apps.setSelectedId} onRegister={() => setShowAppForm(true)}/>
        <RolloutPanel rollout={live.rollout} missing={live.rolloutMissing} selectedName={selected?.name}
          selectedNamespace={selected?.namespace} strategy={plan.strategy} refreshing={live.refreshing} busy={busy}
          onRefresh={() => apps.selectedId && void live.loadRollout(apps.selectedId)}
          onCreate={() => void openPlanForm()} onEdit={() => void openPlanForm()} onAction={(action) => void runAction(action)}/>
      </section>
      <HistoryPanel selected={!!selected} history={live.history}/>
      <section className="bottom-strip"><div className="bottom-icon"><Cloud size={17}/></div><div><strong>Argo Rollouts is the deployment engine</strong><p>This control plane submits commands and reads runtime state from Kubernetes. It does not implement its own rollout controller.</p></div><div className="bottom-meta"><span><span className="live-dot"/> AUTO-REFRESH</span><small>Every 5 seconds</small></div></section>
      <footer><span>RELAY CONTROL PLANE <b>·</b> LOCAL DEVELOPMENT</span><span>Spring Boot API <b>·</b> Fabric8 <b>·</b> Argo Rollouts</span></footer>
    </div>

    {showAppForm && <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setShowAppForm(false)}>
      <form className="modal" onSubmit={registerApplication}><div className="modal-heading"><div><span className="eyebrow">APPLICATION REGISTRY</span><h2>Register an application</h2><p>Connect a workload by its Kubernetes namespace and Rollout name.</p></div><button type="button" className="icon-button" onClick={() => setShowAppForm(false)}><X size={17}/></button></div>
        <label>Application name<input required pattern="[a-z0-9]([-a-z0-9]*[a-z0-9])?" value={appForm.name} onChange={(e) => setAppForm({...appForm,name:e.target.value})} placeholder="payments-service"/></label>
        <label>Kubernetes namespace<input required pattern="[a-z0-9]([-a-z0-9]*[a-z0-9])?" value={appForm.namespace} onChange={(e) => setAppForm({...appForm,namespace:e.target.value})} placeholder="production"/></label>
        <label>Target Rollout name<input required pattern="[a-z0-9]([-a-z0-9]*[a-z0-9])?" value={appForm.targetDeployment} onChange={(e) => setAppForm({...appForm,targetDeployment:e.target.value})} placeholder="payments"/></label>
        <div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setShowAppForm(false)}>Cancel</button><button className="primary-button" disabled={busy === 'register'}>{busy === 'register' ? 'Registering…' : 'Register application'}</button></div>
      </form></div>}

    {showPlanForm && selected && <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setShowPlanForm(false)}>
      <form className="modal wide-modal" onSubmit={savePlan}><div className="modal-heading"><div><span className="eyebrow">ROLLOUT CONFIGURATION</span><h2>{live.rolloutMissing ? 'Create rollout' : 'Update rollout plan'}</h2><p>{isAborted ? 'The image is prefilled from the stable ReplicaSet because the last rollout was aborted.' : 'Values are loaded from the live Argo Rollout. Saved configuration is used only when live fields are unavailable.'}</p></div><button type="button" className="icon-button" onClick={() => setShowPlanForm(false)}><X size={17}/></button></div>
        <label>Container image<input required value={plan.image} onChange={(e) => setPlan({...plan,image:e.target.value})} placeholder="nginx:1.31-alpine"/></label>
        <label>Desired replicas<input type="number" min="1" max="10" required value={plan.replicas} onChange={(e) => setPlan({...plan,replicas:Number(e.target.value)})}/></label>
        <label>Deployment strategy<select value={plan.strategy} onChange={(e) => setPlan({...plan,strategy:e.target.value as RolloutPlan['strategy']})}><option value="CANARY">Canary — gradual traffic shift</option><option value="BLUE_GREEN">Blue-green — preview then switch</option></select></label>
        {plan.strategy === 'CANARY' && <><div className="steps-heading"><div><strong>Canary steps</strong><small>Weights must increase and the final step must reach 100%.</small></div><button type="button" className="text-button" disabled={plan.steps.length >= 10} onClick={() => setPlan({...plan,steps:[...plan.steps.slice(0,-1),{weight:Math.min(99,(plan.steps.at(-1)?.weight || 0)+10),pauseSeconds:30},plan.steps.at(-1) || {weight:100,pauseSeconds:30}]})}><Plus size={14}/> Add step</button></div>
          <div className="step-list">{plan.steps.map((step,index) => <div className="step-row" key={index}><span className="step-index">{String(index+1).padStart(2,'0')}</span><label>Weight (%)<input type="number" min="1" max="100" required value={step.weight} onChange={(e) => updateStep(index,'weight',Number(e.target.value))}/></label><label>Pause (seconds)<input type="number" min="0" max="3600" required value={step.pauseSeconds} onChange={(e) => updateStep(index,'pauseSeconds',Number(e.target.value))}/></label><button type="button" className="remove-step" disabled={plan.steps.length <= 1} onClick={() => setPlan({...plan,steps:plan.steps.filter((_,i) => i !== index)})}><X size={15}/></button></div>)}</div></>}
        <div className="plan-note"><AlertCircle size={15}/>{plan.strategy === 'CANARY' ? 'Canary steps configure Traefik HTTP traffic weights. Apply the matching Traefik Services and IngressRoute from deploy/traffic-routing before testing request distribution.' : 'Blue-green creates a preview service and waits for an explicit promotion before switching the active service.'}</div>
        <div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setShowPlanForm(false)}>Cancel</button><button className="primary-button" disabled={busy === 'plan'}>{busy === 'plan' ? 'Saving…' : live.rolloutMissing ? 'Create rollout' : 'Save configuration'}</button></div>
      </form></div>}
  </AppShell>;
}

export default App;
