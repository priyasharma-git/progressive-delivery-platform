# Progressive Delivery Control Plane

A lightweight control plane for configuring and inspecting progressive deployments through **Argo Rollouts**. Argo owns rollout execution; this service registers applications, validates canary plans, creates Rollout custom resources, and reads live status from Kubernetes.

## Current capabilities

- [x] Spring Boot application registry backed by PostgreSQL
- [x] Application registration, listing, and retrieval
- [x] Kubernetes API integration through Fabric8
- [x] Create Argo Rollout custom resources from canary plans
- [x] Read live rollout status from Kubernetes
- [x] Validate canary weights and pause durations
- [ ] Promote, pause, and abort actions
- [ ] Persist rollout configuration and operator audit events
- [ ] React operator UI
- [ ] Kind-based end-to-end walkthrough

## Architecture

```text
Operator / API client
        |
        v
Spring Boot control plane -------- PostgreSQL
        |
        | Fabric8 Kubernetes client
        v
Kubernetes API
        |
        v
Argo Rollouts controller
        |
        v
Application ReplicaSets / Pods
```

PostgreSQL stores registered application metadata and later desired configuration/audit history. Argo Rollouts owns execution. Kubernetes/Argo status is authoritative for runtime state. The initial canary uses replica-based steps; it does not yet configure traffic splitting or metric analysis.

## Run locally

Requirements: Java 21, Maven 3.9+, Docker Compose, kubectl, and a configured Kubernetes cluster.

```bash
docker compose up -d postgres
kubectl create namespace argo-rollouts
kubectl apply -n argo-rollouts -f https://github.com/argoproj/argo-rollouts/releases/latest/download/install.yaml
kubectl create namespace staging
cd backend
mvn test
mvn spring-boot:run
```

Fabric8 uses local kubeconfig credentials, or the pod service account when deployed in Kubernetes. For in-cluster use, apply `deploy/rbac/control-plane.yaml`; adjust its target namespace and add least-privilege Roles/RoleBindings for each namespace where Rollouts are managed. The current RBAC example is scoped to `staging`.

## API

### Register an application

`POST /api/v1/applications`

```json
{
  "name": "payments-api",
  "namespace": "staging",
  "targetDeployment": "payments"
}
```

### Create a canary Rollout

`POST /api/v1/applications/{applicationId}/rollout`

```json
{
  "image": "nginx:1.27",
  "replicas": 4,
  "steps": [
    { "weight": 20, "pauseSeconds": 30 },
    { "weight": 50, "pauseSeconds": 60 },
    { "weight": 100, "pauseSeconds": 30 }
  ]
}
```

Weights must be strictly increasing and the final step must reach 100%. The created Rollout uses the registered application's namespace and target deployment name. Existing Rollouts are not overwritten.

### Read current status

`GET /api/v1/applications/{applicationId}/rollout`

The response exposes Argo's phase, message, and status map. Status may initially be empty while the controller reconciles the resource; rollout progression is asynchronous.

## Important boundaries

- This is a control-plane wrapper, not a custom rollout controller.
- Runtime state is read from Kubernetes, not copied into PostgreSQL.
- No custom traffic router or metric analysis is included in this first slice.
- Canary only; blue-green is intentionally out of scope for now.
