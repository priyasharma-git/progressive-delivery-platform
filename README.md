# Progressive Delivery Control Plane

An operator-facing control plane for configuring and operating progressive deployments with **Argo Rollouts**. The backend is Java 21 / Spring Boot; the dashboard is React + TypeScript. Argo Rollouts remains the deployment engine: this project creates and updates Rollout custom resources, sends lifecycle commands, and reads live state from Kubernetes.

## Implemented

### Backend
- [x] PostgreSQL-backed application registry (register, list, retrieve)
- [x] Fabric8 Kubernetes client integration
- [x] Create and update Argo Rollout custom resources
- [x] Read live rollout phase, message, status, replica counts and conditions
- [x] Validate canary plans (increasing weights, final weight 100%, pause bounds)
- [x] Pause and resume an in-progress rollout
- [x] Promote one canary step, promote the full rollout, abort to the stable revision, and retry an aborted rollout
- [x] Backend unit tests

### Operator dashboard
- [x] React + TypeScript + Vite
- [x] Application registry and registration form
- [x] Create and edit canary rollout plans
- [x] Live rollout overview with five-second status refresh
- [x] Pause, resume, promote, promote-full, abort and retry controls
- [ ] Browser-based end-to-end tests

## Architecture

```text
React + TypeScript dashboard
          |  /api (Vite development proxy)
          v
Spring Boot REST API  <------>  PostgreSQL
          |
          | Fabric8 Kubernetes client
          v
Kubernetes API
          |
          v
Argo Rollouts controller
          |
          v
ReplicaSets / Pods
```

PostgreSQL stores registered application metadata. Kubernetes and Argo Rollouts are authoritative for runtime state. The backend is a control-plane wrapper; it does not implement its own rollout controller.

## Run locally

Prerequisites: Java 21, Maven 3.9+, Node.js 20+, npm, Docker Compose, kubectl, Minikube (or another Kubernetes cluster), and Argo Rollouts installed in that cluster.

### 1. Start PostgreSQL

From the repository root:

```bash
docker compose up -d postgres
```

The local Compose database defaults to database `progressive_delivery`, username `app`, password `app`, port `5432`. These are development-only credentials.

### 2. Install Argo Rollouts

Ensure kubectl points to the intended development cluster:

```bash
kubectl create namespace argo-rollouts
kubectl apply --server-side -n argo-rollouts -f https://github.com/argoproj/argo-rollouts/releases/download/v1.10.2/install.yaml
kubectl create namespace production
```

If namespaces already exist, Kubernetes may report that they are unchanged or already present. Locally, Fabric8 uses the current kubeconfig. In-cluster, it uses the pod service account. Review `deploy/rbac/control-plane.yaml` and grant least-privilege access in each managed namespace.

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

Open `http://localhost:5173`. Vite proxies `/api/*` to `http://localhost:8080`. Set `VITE_BACKEND_URL` to override the backend address.

## API overview

All endpoints are rooted at `/api/v1`.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/applications` | List registered applications |
| POST | `/applications` | Register an application |
| GET | `/applications/{id}` | Retrieve an application |
| POST | `/applications/{id}/rollout` | Create a canary Rollout |
| PUT | `/applications/{id}/rollout` | Update an existing Rollout plan |
| GET | `/applications/{id}/rollout` | Read live rollout status |
| POST | `/applications/{id}/rollout/pause` | Manually pause |
| POST | `/applications/{id}/rollout/resume` | Resume manual pause |
| POST | `/applications/{id}/rollout/promote` | Approve the current canary step |
| POST | `/applications/{id}/rollout/promote/full` | Skip remaining canary steps |
| POST | `/applications/{id}/rollout/abort` | Abort and return to stable revision |\n| POST | `/applications/{id}/rollout/retry` | Retry the previously aborted desired revision |

Example canary plan:

```json
{
  "image": "nginx:1.31-alpine",
  "replicas": 2,
  "steps": [
    { "weight": 25, "pauseSeconds": 30 },
    { "weight": 50, "pauseSeconds": 60 },
    { "weight": 100, "pauseSeconds": 30 }
  ]
}
```

Weights must be strictly increasing and the final step must be 100%. Pause durations must be between 1 and 3600 seconds. Rollout updates are asynchronous: the API acknowledges the resource update while Argo reconciles it afterwards.

## Current implementation boundaries

- Canary strategy only; blue-green is not implemented.
- No traffic router, ingress/service-mesh integration, or metric analysis is configured. Canary weights are represented through replica scaling, not exact request-traffic percentages.
- No authentication/authorization layer is included; run only in a trusted development environment.
- Runtime state is read from Kubernetes; control-plane actions are recorded in the rollout history table.
- Argo Rollouts is responsible for rollout execution and reconciliation.

## Project structure

```text
backend/    Spring Boot REST API, JPA registry, Fabric8 integration and tests
frontend/   React + TypeScript operator dashboard
deploy/     Kubernetes RBAC example
docs/       Development log and implementation notes
```
