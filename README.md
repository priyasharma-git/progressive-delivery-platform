# Progressive Delivery Control Plane

An operator-facing control plane for configuring and operating progressive deployments with **Argo Rollouts**. It combines a Java 21 / Spring Boot REST API, PostgreSQL-backed application metadata and rollout configuration, a React + TypeScript dashboard, and Kubernetes integration through Fabric8.

The control plane is responsible for configuration and operator actions. **Argo Rollouts remains the deployment engine**: its Kubernetes controller reconciles Rollout resources, manages ReplicaSets, and performs the rollout lifecycle. This project does not implement a competing rollout controller.

## Capabilities

### Application management
- Register and list applications with a Kubernetes namespace and target Rollout name.
- Persist application metadata in PostgreSQL.

### Rollout configuration and operations
- Create and update Argo Rollout custom resources.
- Configure **canary** or **blue-green** strategy.
- Validate canary steps: weights must increase strictly and the final step must reach 100%; each pause duration is bounded from 0 to 3600 seconds.
- Persist the last submitted rollout configuration so it can be loaded again in the dashboard.
- Read live rollout state from Kubernetes, including phase, message, replica information, conditions and stable image where available.
- Pause, resume, promote the current step, promote the full rollout, abort and retry an aborted rollout.
- Record operator actions and their returned rollout phase/message in rollout history.

### Canary traffic routing
- Canary Rollouts reference stable and canary Kubernetes Services and a Traefik weighted service.
- The example Traefik resources under `deploy/traffic-routing/` provide HTTP request routing for the sample `payments` workload.
- Argo Rollouts updates the service selectors and traffic weights as it reconciles the canary. The control plane does not calculate or enforce request weights itself.

### Blue-green
- Blue-green Rollouts reference an active Service and a preview Service.
- Automatic promotion is disabled; the operator explicitly promotes the candidate.
- The sample Services are included in `deploy/traffic-routing/payments-services.yaml`. Equivalent Services must exist for each Rollout name/namespace.

### Operator dashboard
- React, TypeScript and Vite.
- Application registry and registration form.
- Rollout plan creation and editing, with strategy-specific fields.
- Live rollout overview with five-second polling.
- Pause, resume, promote, promote-full, abort and retry controls.
- Rollout action history.
- Component, hook and utility tests with Vitest and Testing Library.

## Architecture

```mermaid
flowchart LR
  OP[Operator] --> UI[React + TypeScript dashboard]
  UI -->|REST /api/v1| API[Spring Boot API]
  API --> DB[(PostgreSQL)]
  API -->|Fabric8 client| K8S[Kubernetes API]
  K8S --> ARGO[Argo Rollouts controller]
  ARGO --> RS[ReplicaSets and Pods]
  subgraph Canary traffic path
    ROUTE[Traefik IngressRoute] --> WT[Traefik weighted service]
    WT --> STABLE[Stable Service]
    WT --> CANARY[Canary Service]
    STABLE --> RS
    CANARY --> RS
  end
  ARGO -. reconciles selectors and weights .-> WT
```

- PostgreSQL stores registered application metadata, the last submitted rollout configuration and operator action history.
- Kubernetes is authoritative for the live Rollout and workload state.
- The backend uses Fabric8 to create, read and update Argo Rollout custom resources.
- Argo Rollouts performs reconciliation and manages ReplicaSets.
- For canary HTTP traffic splitting, Traefik is the routing integration in the sample environment.
- For blue-green, Argo Rollouts switches the active Service after explicit promotion.

See [the architecture notes](docs/architecture.md) for component, lifecycle and strategy diagrams.

## Repository layout

```text
backend/                  Spring Boot API, persistence, Fabric8 integration and tests
frontend/                 React + TypeScript dashboard
deploy/
  rbac/                   Example Kubernetes RBAC resources
  traffic-routing/        Sample stable/canary/active/preview Services and Traefik route
docs/
  architecture.md         Architecture and lifecycle diagrams
  DEVELOPMENT_LOG.md      Implementation notes and verification history
  DEMO_WALKTHROUGH.md     Reproducible local demonstration
docker-compose.yml        Local PostgreSQL service
.use-java21.sh            Git Bash helper for selecting Java 21
```

## Run locally

### Prerequisites

- Java 21
- Maven 3.9+
- Node.js 20+ and npm
- Docker Compose
- kubectl configured for a development Kubernetes cluster (Minikube is used in the walkthrough)
- Argo Rollouts installed in that cluster

For the optional canary HTTP traffic-routing demonstration, also install Helm and Traefik v3 with its Kubernetes CRD provider.

### 1. Start PostgreSQL

From the repository root:

```bash
docker compose up -d postgres
```

The local Compose database uses database `progressive_delivery`, username `app`, password `app`, and port `5432`. These are development-only credentials, not production secrets.

### 2. Install Argo Rollouts

Check that kubectl targets the intended development cluster, then install the controller and create the sample namespace:

```bash
kubectl config current-context
kubectl create namespace argo-rollouts
kubectl apply --server-side -n argo-rollouts -f https://github.com/argoproj/argo-rollouts/releases/download/v1.10.2/install.yaml
kubectl create namespace production
```

If either namespace already exists, the corresponding create command may report that it already exists; continue after verifying it is the intended namespace.

The backend uses the current kubeconfig when run locally. In-cluster deployments need a ServiceAccount and namespace-scoped permissions. Review `deploy/rbac/control-plane.yaml` before adapting it: the example Role and RoleBinding target the `staging` namespace and are not a ready-made production policy. Grant only the permissions and namespaces the control plane needs.

### 3. Start the backend

From the repository root:

```bash
source .use-java21.sh
cd backend
mvn clean verify
mvn spring-boot:run
```

The API listens on `http://localhost:8080`.

### 4. Start the dashboard

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). Vite proxies `/api/*` to `http://localhost:8080`. Set `VITE_BACKEND_URL` to override the backend address.

## API overview

All endpoints are rooted at `/api/v1`.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/applications` | List registered applications |
| POST | `/applications` | Register an application |
| GET | `/applications/{id}` | Retrieve an application |
| POST | `/applications/{id}/rollout` | Create a Rollout |
| PUT | `/applications/{id}/rollout` | Update an existing Rollout |
| GET | `/applications/{id}/rollout` | Read live rollout status |
| GET | `/applications/{id}/rollout/configuration` | Read the saved plan |
| GET | `/applications/{id}/rollout/history` | Read recent operator action history |
| POST | `/applications/{id}/rollout/pause` | Pause the Rollout |
| POST | `/applications/{id}/rollout/resume` | Clear the manual pause |
| POST | `/applications/{id}/rollout/promote` | Approve the current canary pause |
| POST | `/applications/{id}/rollout/promote/full` | Promote the full canary revision |
| POST | `/applications/{id}/rollout/abort` | Abort the candidate revision |
| POST | `/applications/{id}/rollout/retry` | Retry an aborted desired revision |

Example application registration:

```json
{
  "name": "payments-service",
  "namespace": "production",
  "targetDeployment": "payments"
}
```

Example canary plan:

```json
{
  "image": "nginx:1.31-alpine",
  "replicas": 2,
  "strategy": "CANARY",
  "steps": [
    { "weight": 25, "pauseSeconds": 30 },
    { "weight": 50, "pauseSeconds": 60 },
    { "weight": 100, "pauseSeconds": 30 }
  ]
}
```

Example blue-green plan:

```json
{
  "image": "nginx:1.31-alpine",
  "replicas": 2,
  "strategy": "BLUE_GREEN",
  "steps": []
}
```

The strategy defaults to `CANARY` when omitted. Blue-green does not require canary steps.

## Reproducible demo

Follow [the demo walkthrough](docs/DEMO_WALKTHROUGH.md) to register the sample application, create and operate a canary rollout, inspect history, and exercise blue-green promotion. The optional Traefik section demonstrates real HTTP request routing rather than inferring traffic distribution from replica counts.

## Verification

Backend:

```bash
cd backend
mvn clean verify
```

Frontend (from `frontend/`):

```bash
npm ci
npm run format:check
npm run lint
npm run typecheck
npm test
npm run build
```

These commands cover formatting, linting, TypeScript checks, automated frontend tests and the production build. The project does not currently include browser-driven end-to-end tests.

## Scope and limitations

- This is a development/portfolio control plane, not a production-hardened deployment platform.
- Authentication and authorization for dashboard/API users are not implemented. Do not expose the API publicly.
- Kubernetes permissions, network policies, secrets, TLS, ingress hardening, observability and multi-tenant isolation require environment-specific configuration.
- The sample traffic-routing resources are specific to the `payments` Rollout in the `production` namespace. Create equivalent Services and Traefik resources for other workloads.
- The generated Rollout pod template is intentionally minimal and uses a single HTTP container on port 80. It is not a general-purpose workload-import/deployment wizard.
- Canary request percentages depend on the configured Traefik integration and its reconciliation. Without the required routing resources, the Rollout's canary steps alone do not provide an independently verified HTTP traffic split.
- API responses acknowledge Kubernetes resource operations; Argo Rollouts reconciles the desired state asynchronously. Check the live dashboard or Kubernetes resource for the resulting phase.
- Metrics-based analysis, automated rollback policies and browser E2E automation are outside the current scope.

## Technology

| Layer | Technologies |
|---|---|
| Backend | Java 21, Spring Boot 3.4, Spring Data JPA, Bean Validation |
| Kubernetes integration | Fabric8 Kubernetes Client, Argo Rollouts |
| Persistence | PostgreSQL |
| Frontend | React 18, TypeScript, Vite |
| Frontend quality | Vitest, Testing Library, ESLint, Prettier |
| Local environment | Docker Compose, kubectl, Minikube; optional Traefik v3 |
