import type { ReactNode } from 'react';
import {
  Activity,
  ChevronDown,
  Command,
  HelpCircle,
  Layers3,
  RefreshCw,
  Terminal,
} from 'lucide-react';

interface Props {
  applicationCount: number;
  onRefreshActivity: () => void;
  children: ReactNode;
}

export function AppShell({ applicationCount, onRefreshActivity, children }: Props) {
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">
            <Command size={19} />
          </div>
          <div>
            <strong>
              relay<span>.</span>
            </strong>
            <small>PROGRESSIVE DELIVERY</small>
          </div>
        </div>
        <div className="workspace-label">WORKSPACE</div>
        <button className="workspace-switch">
          <div className="workspace-avatar">P</div>
          <span>Personal workspace</span>
          <ChevronDown size={15} />
        </button>
        <div className="nav-label">OPERATIONS</div>
        <button className="nav-item active">
          <Layers3 size={17} /> Applications <span className="nav-count">{applicationCount}</span>
        </button>
        <button className="nav-item" onClick={onRefreshActivity}>
          <Activity size={17} /> Rollout activity
        </button>
        <div className="sidebar-bottom">
          <div className="cluster-card">
            <div className="cluster-top">
              <span className="live-dot" /> CLUSTER CONNECTION
            </div>
            <strong>Local Kubernetes</strong>
            <small>
              <span className="cluster-indicator" /> API reachable through backend
            </small>
          </div>
          <div className="profile-row">
            <div className="profile-avatar">PS</div>
            <div>
              <strong>Project operator</strong>
              <small>Control plane admin</small>
            </div>
            <HelpCircle size={17} />
          </div>
        </div>
      </aside>
      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumbs">
            <span>Workspace</span>
            <span className="slash">/</span>
            <strong>Applications</strong>
          </div>
          <div className="top-actions">
            <span className="environment">
              <span className="live-dot" /> DEVELOPMENT
            </span>
            <button className="icon-button" onClick={onRefreshActivity} title="Refresh">
              <RefreshCw size={16} />
            </button>
            <div className="top-avatar">PS</div>
          </div>
        </header>
        {children}
        <footer>
          <span>
            RELAY CONTROL PLANE <b>·</b> LOCAL DEVELOPMENT
          </span>
          <span>
            <Terminal size={13} /> Spring Boot API <b>·</b> Fabric8 <b>·</b> Argo Rollouts
          </span>
        </footer>
      </main>
    </div>
  );
}
