import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity, AlertCircle, ArrowDownRight, ArrowUpRight, Box, Check, ChevronDown,
  CircleHelp, Cloud, Command, GitBranch, Layers3, LoaderCircle, Plus,
  RefreshCw, Rocket, Server, ShieldCheck, Terminal, X
} from 'lucide-react';
import { api, type Application, type Rollout, type RolloutPlan, type RolloutHistoryEntry } from './api';

const phaseTone = (phase?: string | null) => {
  const value = (phase || 'unknown').toLowerCase();
  if (value === 'healthy') return 'healthy';
  if (value === 'progressing' || value === 'paused') return 'progressing';
  if (value === 'degraded' || value === 'unhealthy' || value === 'aborted' || value === 'failed') return 'degraded';
  return 'neutral';
};

const numberValue = (value: unknown) => typeof value === 'number' ? value : Number(value || 0);
const textValue = (value: unknown) => typeof value === 'string' ? value : '—';

function App() {
  const [applications, setApplications] = useState<Application[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [rollout, setRollout] = useState<Rollout | null>(null);
  const [history, setHistory] = useState<RolloutHistoryEntry[]>([]);
  const [rolloutMissing, setRolloutMissing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showAppForm, setShowAppForm] = useState(false);
  const [showPlanForm, setShowPlanForm] = useState(false);
  const [appForm, setAppForm] = useState({ name: '', namespace: 'production', targetDeployment: '' });
  const [plan, setPlan] = useState<RolloutPlan>({
    image: 'nginx:1.31-alpine',
    replicas: 2,
    strategy: 'CANARY',
    steps: [{ weight: 25, pauseSeconds: 30 }, { weight: 50, pauseSeconds: 60 }, { weight: 100, pauseSeconds: 30 }]
  });

  const selected = useMemo(
    () => applications.find((application) => application.id === selectedId) || null,
    [applications, selectedId]
  );
  const status = rollout?.status || {};
  const conditions = Array.isArray(status.conditions) ? status.conditions as Array<Record<string, unknown>> : [];
  const phase = rollout?.lifecycleState || rollout?.phase || 'Unknown';
  const isAborted = phase.toLowerCase() === 'aborted' || status.abort === true
    || (status.abort !== false && conditions.some((condition) => condition.reason === 'RolloutAborted'));
  const replicas = rollout?.desiredReplicas ?? numberValue(status.replicas);
  const ready = numberValue(status.readyReplicas);
  const updated = numberValue(status.updatedReplicas);
  const currentStep = numberValue(status.currentStepIndex);
  const stepCount = (rollout?.strategy || plan.strategy) === 'CANARY' ? (rollout?.steps?.length || plan.steps.length) : 0;
  // The factory emits a setWeight followed by a pause for every configured step.
  // Argo's currentStepIndex therefore counts twice as many entries as the UI plan.
  const logicalStep = stepCount > 0
    ? Math.min(stepCount, Math.floor(currentStep / 2) + 1)
    : 0;
  const isHealthy = phase.toLowerCase() === 'healthy';
  const pauseConditions = Array.isArray(status.pauseConditions) ? status.pauseConditions : [];
  const isFinalCanaryPause = pauseConditions.length > 0
    && stepCount > 0 && currentStep >= (stepCount * 2 - 1);
  const progress = isHealthy ? 100 : stepCount > 0
    ? Math.min(96, Math.round((logicalStep / stepCount) * 100))
    : 0;

  const loadApplications = useCallback(async (keepSelection = true) => {
    const rows = await api.applications();
    setApplications(rows);
    setSelectedId((current) => {
      if (keepSelection && current && rows.some((row) => row.id === current)) return current;
      return rows[0]?.id || '';
    });
  }, []);

  const loadRollout = useCallback(async (id: string, quiet = false) => {
    if (!quiet) setRefreshing(true);
    try {
      const data = await api.getRollout(id);
      setRollout(data);
      setRolloutMissing(false);
      const events = await api.getRolloutHistory(id);
      setHistory(events);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to load rollout';
      if (message.includes('404')) {
        setRollout(null);
        setHistory([]);
        setRolloutMissing(true);
      } else {
        setError(message);
      }
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    api.applications()
      .then((rows) => {
        setApplications(rows);
        setSelectedId(rows[0]?.id || '');
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to connect to the API'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    setRollout(null);
    setRolloutMissing(false);
    if (selectedId) loadRollout(selectedId, true);
  }, [selectedId, loadRollout]);

  useEffect(() => {
    if (!selectedId) return;
    const timer = window.setInterval(() => loadRollout(selectedId, true), 5000);
    return () => window.clearInterval(timer);
  }, [selectedId, loadRollout]);

  const refresh = async () => {
    setError('');
    await Promise.all([loadApplications(), selectedId ? loadRollout(selectedId) : Promise.resolve()]);
  };

  const registerApplication = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy('register');
    setError('');
    try {
      const created = await api.registerApplication(appForm);
      const rows = await api.applications();
      setApplications(rows);
      setSelectedId(created.id);
      setAppForm({ name: '', namespace: 'production', targetDeployment: '' });
      setShowAppForm(false);
      setNotice('Application registered');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not register application');
    } finally {
      setBusy('');
    }
  };

  const savePlan = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selected) return;
    setBusy('plan');
    setError('');
    try {
      const saved = rolloutMissing
        ? await api.createRollout(selected.id, plan)
        : await api.updateRollout(selected.id, plan);
      setRollout(saved);
      setRolloutMissing(false);
      setShowPlanForm(false);
      setNotice(rolloutMissing ? 'Rollout created' : 'Rollout configuration updated');
      await loadRollout(selected.id, true);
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
      const [saved, live] = await Promise.all([
        api.getRolloutConfiguration(selected.id),
        rolloutMissing ? Promise.resolve(null) : api.getRollout(selected.id)
      ]);
      const liveSteps = live?.steps || [];
      const configuredSteps = liveSteps.length ? liveSteps : (saved?.steps || []);
      setPlan({
        image: live?.lifecycleState === 'ABORTED'
          ? (live.stableImage || '')
          : (live?.image || saved?.image || ''),
        replicas: live?.desiredReplicas || saved?.replicas || 2,
        strategy: live?.strategy || saved?.strategy || 'CANARY',
        steps: configuredSteps.length ? configuredSteps : [
          { weight: 25, pauseSeconds: 30 },
          { weight: 50, pauseSeconds: 60 },
          { weight: 100, pauseSeconds: 30 }
        ]
      });
      setShowPlanForm(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the current rollout configuration');
    }
  };

  const runAction = async (action: 'pause' | 'resume' | 'promote' | 'promote/full' | 'abort' | 'retry') => {
    if (!selected) return;
    const labels = { pause: 'Pause', resume: 'Resume', promote: 'Promote', 'promote/full': 'Promote full', abort: 'Abort', retry: 'Retry' };
    if (action === 'abort' && !window.confirm('Abort this rollout and return to the stable revision?')) return;
    setBusy(action);
    setError('');
    try {
      const updatedRollout = await api.action(selected.id, action);
      setRollout(updatedRollout);
      setNotice(`${labels[action]} command sent to Argo Rollouts`);
      await loadRollout(selected.id, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : `Could not ${labels[action].toLowerCase()} rollout`);
    } finally {
      setBusy('');
    }
  };

  const updateStep = (index: number, key: 'weight' | 'pauseSeconds', value: number) => {
    setPlan((current) => ({
      ...current,
      steps: current.steps.map((step, stepIndex) => stepIndex === index ? { ...step, [key]: value } : step)
    }));
  };

  if (loading) return <div className="loading-screen"><LoaderCircle className="spin" size={26} /><span>Connecting to control plane</span></div>;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark"><Command size={19} /></div>
          <div><strong>relay<span>.</span></strong><small>PROGRESSIVE DELIVERY</small></div>
        </div>
        <div className="workspace-label">WORKSPACE</div>
        <button className="workspace-switch"><div className="workspace-avatar">P</div><span>Personal workspace</span><ChevronDown size={15} /></button>
        <div className="nav-label">OPERATIONS</div>
        <button className="nav-item active"><Layers3 size={17} /> Applications <span className="nav-count">{applications.length}</span></button>
        <button className="nav-item" onClick={() => selectedId && loadRollout(selectedId)}><Activity size={17} /> Rollout activity</button>
        <div className="sidebar-bottom">
          <div className="cluster-card">
            <div className="cluster-top"><span className="live-dot" /> CLUSTER CONNECTION</div>
            <strong>Local Kubernetes</strong>
            <small><span className="cluster-indicator" /> API reachable through backend</small>
          </div>
          <div className="profile-row"><div className="profile-avatar">PS</div><div><strong>Project operator</strong><small>Control plane admin</small></div><CircleHelp size={17} /></div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumbs"><span>Workspace</span><span className="slash">/</span><strong>Applications</strong></div>
          <div className="top-actions"><span className="environment"><span className="live-dot" /> DEVELOPMENT</span><button className="icon-button" onClick={refresh} title="Refresh"><RefreshCw size={16} className={refreshing ? 'spin' : ''} /></button><div className="top-avatar">PS</div></div>
        </header>

        <div className="page-content">
          <section className="page-heading">
            <div><div className="eyebrow"><span className="eyebrow-line" /> DELIVERY CONTROL</div><h1>Applications</h1><p>Manage progressive deployments and observe rollout health across your workloads.</p></div>
            <button className="primary-button" onClick={() => setShowAppForm(true)}><Plus size={16} /> Register application</button>
          </section>

          {error && <div className="alert error-alert"><AlertCircle size={17} /><span>{error}</span><button onClick={() => setError('')}><X size={15} /></button></div>}
          {notice && <div className="alert success-alert"><Check size={16} /><span>{notice}</span><button onClick={() => setNotice('')}><X size={15} /></button></div>}

          <section className="summary-grid">
            <div className="summary-card"><div className="summary-icon purple"><Layers3 size={17} /></div><div className="summary-label">REGISTERED APPS</div><strong>{applications.length.toString().padStart(2, '0')}</strong><small>In this workspace</small></div>
            <div className="summary-card"><div className="summary-icon blue"><Rocket size={17} /></div><div className="summary-label">ACTIVE ROLLOUT</div><strong>{rollout ? 1 : 0}</strong><small>{rollout ? 'Selected application' : 'No rollout detected'}</small></div>
            <div className="summary-card"><div className="summary-icon green"><ShieldCheck size={17} /></div><div className="summary-label">READY PODS (ALL REVISIONS)</div><strong>{ready}</strong><small>{rollout ? `Desired target: ${replicas}` : 'Awaiting workload'}</small></div>
            <div className="summary-card"><div className="summary-icon amber"><Activity size={17} /></div><div className="summary-label">ROLLOUT PHASE</div><strong className="phase-summary">{rollout ? phase : '—'}</strong><small>{rollout ? 'Live Argo Rollouts status' : 'Select an application'}</small></div>
          </section>

          <section className="content-grid">
            <div className="panel application-panel">
              <div className="panel-heading"><div><h2>Application registry</h2><p>Registered workloads connected to this control plane</p></div><span className="subtle-count">{applications.length} TOTAL</span></div>
              {applications.length === 0 ? <div className="empty-state"><div className="empty-icon"><Box size={22} /></div><strong>No applications yet</strong><p>Register a Kubernetes workload to start managing its delivery lifecycle.</p><button className="secondary-button" onClick={() => setShowAppForm(true)}><Plus size={15} /> Add first application</button></div> :
                <div className="application-list">{applications.map((application) => <button key={application.id} className={application.id === selectedId ? 'application-row selected' : 'application-row'} onClick={() => setSelectedId(application.id)}><div className="app-icon"><Server size={17} /></div><div className="app-info"><strong>{application.name}</strong><small>{application.namespace} <span>·</span> {application.targetDeployment}</small></div><span className="app-row-phase"><i className={application.id === selectedId && rollout ? `phase-dot ${phaseTone(phase)}` : 'phase-dot neutral'} />{application.id === selectedId && rollout ? phase : 'View'}</span><ArrowDownRight size={15} className="row-arrow" /></button>)}</div>}
            </div>

            <div className="panel rollout-panel">
              <div className="panel-heading"><div><h2>Rollout overview</h2><p>{selected ? `${selected.name} · ${selected.namespace}` : 'Select an application to inspect its rollout'}</p></div><button className="icon-button small" onClick={() => selectedId && loadRollout(selectedId)} title="Refresh rollout"><RefreshCw size={15} className={refreshing ? 'spin' : ''} /></button></div>
              {!selected ? <div className="empty-state compact"><div className="empty-icon"><GitBranch size={21} /></div><strong>Nothing selected</strong><p>Choose an application from the registry.</p></div> :
                rolloutMissing ? <div className="empty-state compact"><div className="empty-icon"><Rocket size={21} /></div><strong>No rollout found</strong><p>This application is registered, but no Argo Rollout exists yet.</p><button className="primary-button" onClick={openPlanForm}><Plus size={15} /> Create rollout</button></div> :
                !rollout ? <div className="empty-state compact"><LoaderCircle size={21} className="spin" /><strong>Loading rollout state</strong><p>Reading the current resource from Kubernetes.</p></div> :
                <>
                  <div className="rollout-identity"><div className="rollout-symbol"><GitBranch size={18} /></div><div><strong>{rollout.name}</strong><small><span className="mono">{rollout.namespace}</span> <span className="divider-dot">/</span> Argo Rollout <span className="divider-dot">/</span> {(rollout.strategy || plan.strategy) === 'BLUE_GREEN' ? 'Blue-green' : 'Canary'}</small></div><span className={`phase-pill ${phaseTone(phase)}`}><i />{phase}</span></div>
                  <div className="progress-block"><div className="progress-label"><span>ROLLOUT PROGRESSION</span><strong>{isAborted && stepCount > 0 ? `Aborted at step ${logicalStep}/${stepCount}` : (rollout.strategy || plan.strategy) === 'CANARY' ? logicalStep : (isHealthy ? 'Complete' : '—')} <small>{!isAborted && (rollout.strategy || plan.strategy) === 'CANARY' ? `/ ${stepCount} steps` : ''}</small></strong></div><div className="progress-track"><div className="progress-fill" style={{ width: `${progress}%` }} /></div><div className="progress-foot">{isAborted ? <><span>Serving revision <b>{textValue(status.stableRS)}</b></span><span>Aborted revision <b>{textValue(status.currentPodHash)}</b></span></> : <><span>Candidate revision <b>{textValue(status.currentPodHash)}</b></span><span>Stable revision <b>{textValue(status.stableRS)}</b></span></>}</div>{isFinalCanaryPause && <div className="promotion-hint"><strong>All traffic steps reached.</strong><span>The new revision is receiving 100% of traffic. Promote it to make it the stable version.</span></div>}</div>
                  <div className="replica-grid"><div><small>DESIRED</small><strong>{replicas}</strong></div><div><small>READY (TOTAL)</small><strong>{ready}</strong></div><div><small>UPDATED</small><strong>{updated}</strong></div></div><div className="replica-note">Ready counts include pods from both stable and canary revisions during a rollout.</div>
                  <div className="rollout-message"><div className="message-icon"><Activity size={15} /></div><div><small>CONTROLLER MESSAGE</small><p>{rollout.message || 'Waiting for Argo Rollouts to report a message.'}</p></div></div>
                  <div className="rollout-actions"><div className="action-label">ROLLOUT CONTROLS</div><div className="action-grid"><button className="secondary-button" disabled={!!busy || isAborted} onClick={() => runAction('pause')}><span>Ⅱ</span> Pause</button><button className="secondary-button" disabled={!!busy || isAborted} onClick={() => runAction('resume')}><ArrowUpRight size={15} /> Resume</button><button className="secondary-button" disabled={!!busy || isAborted} onClick={() => runAction('promote')}><ArrowUpRight size={15} /> Promote step</button><button className={isFinalCanaryPause ? 'primary-button' : 'secondary-button'} disabled={!!busy || isAborted} onClick={() => runAction('promote/full')}><Rocket size={15} /> {isFinalCanaryPause ? 'Promote to stable' : 'Promote full'}</button><button className="danger-button" disabled={!!busy || isAborted} onClick={() => runAction('abort')}><X size={15} /> Abort rollout</button>{isAborted && <button className="primary-button" disabled={!!busy} onClick={() => runAction('retry')}><RefreshCw size={15} /> Retry rollout</button>}<button className="secondary-button" disabled={!!busy} onClick={openPlanForm}><GitBranch size={15} /> Edit plan</button></div>{busy && <div className="busy-note"><LoaderCircle size={13} className="spin" /> Sending {busy.replace('/', ' ')} command…</div>}</div>
                  <div className="conditions-section"><div className="action-label">LATEST CONDITIONS <span>{conditions.length}</span></div>{conditions.length === 0 ? <p className="no-conditions">No conditions reported yet.</p> : conditions.slice(-3).reverse().map((condition, index) => <div className="condition-row" key={String(condition.type || index)}><span className={String(condition.status) === 'True' ? 'condition-check good' : 'condition-check'}>{String(condition.status) === 'True' ? <Check size={11} /> : <AlertCircle size={11} />}</span><div><strong>{textValue(condition.type)}</strong><small>{textValue(condition.reason)} · {textValue(condition.message)}</small></div><time>{String(condition.status || '—')}</time></div>)}</div>
                </>}
            </div>
          </section>

          <section className="panel history-panel">
            <div className="panel-heading"><div><h2>Rollout history</h2><p>Persisted control-plane actions for the selected application</p></div><span className="subtle-count">{history.length} EVENTS</span></div>
            {!selected ? <p className="no-conditions">Select an application to view its history.</p> : history.length === 0 ? <p className="no-conditions">No recorded rollout actions yet.</p> :
              <div className="conditions-section">{history.map((entry) => <div className="condition-row" key={entry.id}><span className="condition-check good"><Activity size={11} /></span><div><strong>{entry.action} · {entry.phase || 'submitted'}</strong><small>{entry.message || entry.rolloutName + ' / ' + entry.namespace}</small></div><time>{new Date(entry.occurredAt).toLocaleString()}</time></div>)}</div>}
          </section>

          <section className="bottom-strip"><div className="bottom-icon"><Cloud size={17} /></div><div><strong>Argo Rollouts is the deployment engine</strong><p>This control plane submits commands and reads runtime state from Kubernetes. It does not implement its own rollout controller.</p></div><div className="bottom-meta"><span><span className="live-dot" /> AUTO-REFRESH</span><small>Every 5 seconds</small></div></section>
          <footer><span>RELAY CONTROL PLANE <b>·</b> LOCAL DEVELOPMENT</span><span><Terminal size={13} /> Spring Boot API <b>·</b> Fabric8 <b>·</b> Argo Rollouts</span></footer>
        </div>
      </main>

      {showAppForm && <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setShowAppForm(false)}><form className="modal" onSubmit={registerApplication}><div className="modal-heading"><div><span className="eyebrow">APPLICATION REGISTRY</span><h2>Register an application</h2><p>Connect a workload by its Kubernetes namespace and Rollout name.</p></div><button type="button" className="icon-button" onClick={() => setShowAppForm(false)}><X size={17} /></button></div><label>Application name<input required pattern="[a-z0-9]([-a-z0-9]*[a-z0-9])?" value={appForm.name} onChange={(e) => setAppForm({ ...appForm, name: e.target.value })} placeholder="payments-service" /></label><label>Kubernetes namespace<input required pattern="[a-z0-9]([-a-z0-9]*[a-z0-9])?" value={appForm.namespace} onChange={(e) => setAppForm({ ...appForm, namespace: e.target.value })} placeholder="production" /></label><label>Target Rollout name<input required pattern="[a-z0-9]([-a-z0-9]*[a-z0-9])?" value={appForm.targetDeployment} onChange={(e) => setAppForm({ ...appForm, targetDeployment: e.target.value })} placeholder="payments" /></label><div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setShowAppForm(false)}>Cancel</button><button className="primary-button" disabled={busy === 'register'}>{busy === 'register' ? <LoaderCircle size={15} className="spin" /> : <Plus size={15} />} Register application</button></div></form></div>}

      {showPlanForm && selected && <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setShowPlanForm(false)}><form className="modal wide-modal" onSubmit={savePlan}><div className="modal-heading"><div><span className="eyebrow">ROLLOUT CONFIGURATION</span><h2>{rolloutMissing ? 'Create rollout' : 'Update rollout plan'}</h2><p>{isAborted ? 'The image is prefilled from the stable ReplicaSet because the last rollout was aborted.' : 'Values are loaded from the live Argo Rollout. Saved configuration is used only when live fields are unavailable.'}</p></div><button type="button" className="icon-button" onClick={() => setShowPlanForm(false)}><X size={17} /></button></div><label>Container image<input required value={plan.image} onChange={(e) => setPlan({ ...plan, image: e.target.value })} placeholder="nginx:1.31-alpine" /></label><label>Desired replicas<input type="number" min="1" max="10" required value={plan.replicas} onChange={(e) => setPlan({ ...plan, replicas: Number(e.target.value) })} /></label><label>Deployment strategy<select value={plan.strategy} onChange={(e) => setPlan({ ...plan, strategy: e.target.value as RolloutPlan['strategy'] })}><option value="CANARY">Canary — gradual traffic shift</option><option value="BLUE_GREEN">Blue-green — preview then switch</option></select></label>{plan.strategy === 'CANARY' && <><div className="steps-heading"><div><strong>Canary steps</strong><small>Weights must increase and the final step must reach 100%.</small></div><button type="button" className="text-button" disabled={plan.steps.length >= 10} onClick={() => setPlan({ ...plan, steps: [...plan.steps.slice(0, -1), { weight: Math.min(99, (plan.steps[plan.steps.length - 1]?.weight || 0) + 10), pauseSeconds: 30 }, plan.steps[plan.steps.length - 1] || { weight: 100, pauseSeconds: 30 }] })}><Plus size={14} /> Add step</button></div><div className="step-list">{plan.steps.map((step, index) => <div className="step-row" key={index}><span className="step-index">{String(index + 1).padStart(2, '0')}</span><label>Weight (%)<input type="number" min="1" max="100" required value={step.weight} onChange={(e) => updateStep(index, 'weight', Number(e.target.value))} /></label><label>Pause (seconds)<input type="number" min="0" max="3600" required value={step.pauseSeconds} onChange={(e) => updateStep(index, 'pauseSeconds', Number(e.target.value))} /></label><button type="button" className="remove-step" disabled={plan.steps.length <= 1} onClick={() => setPlan({ ...plan, steps: plan.steps.filter((_, stepIndex) => stepIndex !== index) })}><X size={15} /></button></div>)}</div></>}<div className="plan-note"><AlertCircle size={15} /> {plan.strategy === 'CANARY' ? 'Canary steps configure Traefik HTTP traffic weights. Apply the matching Traefik Services and IngressRoute from deploy/traffic-routing before testing request distribution.' : 'Blue-green creates a preview service and waits for an explicit promotion before switching the active service.'}</div><div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setShowPlanForm(false)}>Cancel</button><button className="primary-button" disabled={busy === 'plan'}>{busy === 'plan' ? <LoaderCircle size={15} className="spin" /> : <Check size={15} />} {rolloutMissing ? 'Create rollout' : 'Save configuration'}</button></div></form></div>}
    </div>
  );
}

export default App;