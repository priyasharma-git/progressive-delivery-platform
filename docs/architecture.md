# Architecture

## 1. System context

The Progressive Delivery Control Plane is an operator-facing interface over Argo Rollouts. It owns application registration, saved rollout configuration and an audit-like record of operator actions. It does not own the rollout reconciliation loop.

```mermaid
flowchart TB
  OP[Operator] --> UI[React + TypeScript dashboard]
  UI -->|HTTP /api/v1| API[Spring Boot REST API]
  API --> APP[(Application registry)]
  API --> CFG[(Saved rollout configuration)]
  API --> HIST[(Rollout action history)]
  API -->|Fabric8 Kubernetes client| K8S[Kubernetes API]
  K8S --> ARGO[Argo Rollouts controller]
  ARGO --> RS[ReplicaSets]
  RS --> PODS[Application Pods]
  TRAEFIK[Traefik IngressRoute] --> WEIGHT[Traefik weighted TraefikService]
  WEIGHT --> STABLE[Stable Service]
  WEIGHT --> CANARY[Canary Service]
  STABLE --> PODS
  CANARY --> PODS
  ARGO -. updates Service selectors and Traefik weights .-> WEIGHT
```

### Responsibility boundaries

| Component | Responsibility |
|---|---|
| React dashboard | Collect operator input, display live state, invoke API actions |
| Spring Boot API | Validate requests, coordinate persistence and Kubernetes operations, map responses |
| PostgreSQL | Store registered application metadata, last submitted plan and operator action history |
| Fabric8 client | Read and mutate Kubernetes resources through the Kubernetes API |
| Argo Rollouts controller | Reconcile Rollout resources, manage ReplicaSets and execute rollout strategies |
| Traefik | Route incoming HTTP requests to stable/canary Services for the sample canary integration |

Kubernetes is authoritative for live rollout state. PostgreSQL is not used as a mirror of the full runtime status.

## 2. Backend request and reconciliation flow

```mermaid
sequenceDiagram
  actor Operator
  participant UI as React dashboard
  participant API as Spring Boot API
  participant DB as PostgreSQL
  participant K8s as Kubernetes API
  participant Argo as Argo Rollouts controller

  Operator->>UI: Submit rollout plan
  UI->>API: POST /applications/{id}/rollout
  API->>DB: Load registered application
  API->>API: Validate strategy and canary steps
  API->>K8s: Create argoproj.io/v1alpha1 Rollout
  K8s-->>API: Created resource
  API->>DB: Save plan and CREATE history entry
  API-->>UI: Return rollout response
  Argo->>K8s: Watch and reconcile Rollout
  Argo->>K8s: Create/update ReplicaSets and Services
  UI->>API: GET /applications/{id}/rollout
  API->>K8s: Read current Rollout and stable ReplicaSet image
  K8s-->>API: Live resource state
  API-->>UI: Return current status
```

The API operation and controller reconciliation are asynchronous relative to one another. A successful create/update/action response means the Kubernetes API accepted the operation; it does not mean the rollout has already completed.

## 3. Canary strategy with Traefik

The resource factory creates a canary strategy with references derived from the Rollout name:

- `<rollout-name>-stable`
- `<rollout-name>-canary`
- `<rollout-name>-traffic` (TraefikService)

For the sample Rollout named `payments`, these are `payments-stable`, `payments-canary` and `payments-traffic`.

```mermaid
flowchart LR
  CLIENT[HTTP client] --> ROUTE[Traefik IngressRoute]
  ROUTE --> WEIGHT[payments-traffic<br/>weighted TraefikService]
  WEIGHT --> STABLE[payments-stable Service]
  WEIGHT --> CANARY[payments-canary Service]
  STABLE --> STABLEPODS[Stable ReplicaSet Pods]
  CANARY --> CANARYPODS[Canary ReplicaSet Pods]
  ARGO[Argo Rollouts controller] -. adjusts Service selectors .-> STABLE
  ARGO -. adjusts Service selectors .-> CANARY
  ARGO -. reconciles requested traffic weight .-> WEIGHT
```

The `setWeight` steps are interpreted through the configured Traefik integration. The control plane does not itself distribute HTTP requests. The Services and Traefik custom resources must exist before the Rollout is exercised. The sample manifests and local installation instructions are in [deploy/traffic-routing](../deploy/traffic-routing/README.md).

## 4. Blue-green strategy

The resource factory configures:

- `<rollout-name>-active` as the active Service.
- `<rollout-name>-preview` as the preview Service.
- `autoPromotionEnabled: false`, requiring explicit operator promotion.
- `previewReplicaCount` equal to the requested replica count.

```mermaid
flowchart TD
  OP[Operator] -->|create/update plan| API[Spring Boot API]
  API --> K8S[Kubernetes API]
  K8S --> ARGO[Argo Rollouts controller]
  ARGO --> STABLE[Current stable ReplicaSet]
  ARGO --> PREVIEW[New preview ReplicaSet]
  ACTIVE_SVC[Active Service] --> STABLE
  PREVIEW_SVC[Preview Service] --> PREVIEW
  OP -->|promote| API
  API -->|promotion request| K8S
  ARGO -->|switch active Service selector| ACTIVE_SVC
  ARGO --> NEWSTABLE[New stable ReplicaSet]
```

For a Rollout named `payments`, the Services must be named `payments-active` and `payments-preview` in the same namespace. The sample Services are included in `deploy/traffic-routing/payments-services.yaml` alongside the canary Services. The control plane currently does not create these Services automatically.

## 5. Rollout lifecycle operations

| Dashboard action | Backend behaviour | Argo Rollouts behaviour |
|---|---|---|
| Pause | Set `spec.paused=true` | Pause reconciliation/progression |
| Resume | Set `spec.paused=false` | Clear the manual pause; configured timed pauses remain meaningful |
| Promote | Clear current pause conditions through the status subresource | Approve the current paused step |
| Promote full | Set `status.promoteFull=true` | Skip remaining canary steps and promote the candidate |
| Abort | Set `status.abort=true` | Abort the candidate and retain the stable revision |
| Retry | Allowed only when the resource is marked aborted; clear abort flag | Retry the previously desired revision |

The API records action name, returned phase and controller message in rollout history. The history is an action log, not a complete event stream of every controller reconciliation.

## 6. Persistence model

```mermaid
erDiagram
  APPLICATION ||--o| ROLLOUT_CONFIGURATION : has
  APPLICATION ||--o{ ROLLOUT_HISTORY : records
  APPLICATION {
    UUID id
    string name
    string namespace
    string targetDeployment
    instant createdAt
  }
  ROLLOUT_CONFIGURATION {
    UUID applicationId
    string image
    int replicas
    string strategy
    string canarySteps
    instant updatedAt
  }
  ROLLOUT_HISTORY {
    UUID id
    UUID applicationId
    string rolloutName
    string namespace
    string action
    string phase
    string message
    instant occurredAt
  }
```

The configuration table stores the last submitted plan, which is useful when reopening the form. It is distinct from live Kubernetes state. The dashboard prefers live values where available and falls back to saved configuration for fields not exposed by the live response.

## 7. Frontend structure

The dashboard entry point composes feature-level UI and delegates data/state concerns to hooks:

- `components/applications/`: application registry and summary views.
- `components/rollouts/`: rollout status and lifecycle controls.
- `components/forms/`: application and rollout configuration forms.
- `components/history/`: operator action history.
- `components/layout/`: application shell and page layout.
- `components/common/`: reusable loading and common UI.
- `hooks/`: application data, rollout data and polling.
- `utils/`: formatting and rollout-related helpers.
- `types/` (or the shared `types` module): API and UI types.

Vitest and Testing Library cover frontend units/components. Browser-driven E2E tests are not currently part of the project.

## 8. Important implementation boundaries

- The control plane does not implement a rollout controller.
- The sample workload factory generates a minimal single-container HTTP workload; it is not yet a generic existing-workload import/deployment workflow.
- Canary traffic splitting requires the external Traefik resources and compatible application Services.
- Blue-green requires pre-existing active and preview Services.
- Authentication, production-grade authorization, metrics analysis, automated rollback policy and multi-tenant isolation are not implemented.
- Kubernetes API state changes asynchronously after an API request is accepted.
