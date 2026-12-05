# Development Log: Progressive Delivery Control Plane

This log records the major implementation decisions and the behaviour exercised during development. It distinguishes implemented capabilities from environment-specific verification; it is not intended to imply that every possible Kubernetes configuration has been tested.

## 1. Development environment

The project was developed on Windows using Git Bash, with a local PostgreSQL container and Minikube for Kubernetes experiments.

- Java 21 (Eclipse Temurin) and Maven 3.9+
- Docker Desktop / Docker Compose
- kubectl and Minikube
- PostgreSQL 16
- Spring Boot 3.4.4
- Fabric8 Kubernetes Client 7.3.1
- React 18, TypeScript, Vite and Vitest
- Argo Rollouts installed in the Minikube cluster

A repository-level `.use-java21.sh` helper selects Java 21 for the backend shell. PostgreSQL is started from the repository root:

```bash
source .use-java21.sh
docker compose up -d postgres
```

## 2. Kubernetes and Argo Rollouts setup

Minikube was used as the local Kubernetes environment. The active kubectl context and node readiness were checked before installing the Argo Rollouts CRD and controller and creating the `production` namespace.

The initial client-side apply of the Argo installation encountered Kubernetes' annotation-size limit. Server-side apply resolved the installation issue:

```bash
kubectl apply --server-side -n argo-rollouts -f https://github.com/argoproj/argo-rollouts/releases/download/v1.10.2/install.yaml
```

The backend uses the current kubeconfig when run locally. The checked-in RBAC manifest is an example only: its Role and RoleBinding target `staging`, so deployments into another namespace need an appropriately scoped policy.

## 3. Backend foundation and application registry

The backend is a Spring Boot REST API. Spring Data JPA persists registered application metadata, while Fabric8 communicates with the Kubernetes API.

The application registry stores:
- Application name (also used as the pod label by the generated sample Rollout).
- Kubernetes namespace.
- Target Rollout resource name.

The API validates these names as lowercase Kubernetes DNS labels. A registered application is therefore a reference/configuration record; registering it does not itself deploy a workload.

## 4. Argo Rollout resource creation and updates

The rollout implementation is separated into:
- `RolloutController`: REST endpoints.
- `RolloutService`: orchestration, validation and persistence.
- `RolloutResourceFactory`: constructs the Argo Rollout custom resource.
- `ArgoRolloutClient` / `Fabric8ArgoRolloutClient`: Kubernetes operations.
- Response and persistence types for live status, saved configuration and action history.

The backend creates `argoproj.io/v1alpha1` Rollout resources. For updates, it reads the existing resource and retains Kubernetes metadata, including the resource version, before submitting the desired spec. This avoids treating an update as a blind replacement.

The generated pod template is intentionally minimal: one HTTP container on port 80. The project does not yet import arbitrary existing Deployments or provide a general workload authoring experience.

## 5. Canary strategy and lifecycle

The canary plan accepts a container image, replica count and ordered steps. Validation requires strictly increasing weights, a final weight of 100%, and pause durations within the request bounds.

The lifecycle API supports:
- Pause and resume through the Rollout spec's manual pause flag.
- Normal promotion to approve the current paused step.
- Full promotion to skip remaining canary steps.
- Abort of the candidate revision.
- Retry, restricted to a Rollout whose status is marked aborted.

During manual verification in Minikube, canary progression, pause/resume, normal promotion, full promotion and abort were exercised. An aborted rollout can report a Degraded phase while the stable ReplicaSet remains available; the phase describes the rollout outcome, not necessarily an outage of the stable application.

The API request is not synchronous with controller completion. The controller reconciles the accepted resource update after the API call returns.

## 6. Traefik HTTP traffic routing

The canary resource factory references stable and canary Services and a TraefikService named from the Rollout name. The sample manifests under `deploy/traffic-routing/` define the four sample Services (stable, canary, active and preview) and a Traefik IngressRoute/weighted TraefikService.

The local routing guide documents Traefik v3 installation, manifest application and a Minikube access path. For meaningful traffic verification, the stable and candidate application versions must return distinguishable responses. Request distribution should be measured through the same Traefik endpoint over a sufficiently large sample; replica counts are not evidence of HTTP request percentages.

This integration is specific to the sample workload and requires the external Traefik CRDs/provider. It is not a generic ingress abstraction.

## 7. Blue-green strategy

Blue-green was added alongside canary. The resource factory configures:
- An active Service and a preview Service derived from the Rollout name.
- Automatic promotion disabled.
- Preview replicas equal to the desired replica count.

The operator explicitly promotes the preview revision. The Services must exist before creating the Rollout; the control plane currently references them but does not provision them. The sample active/preview Services are included in the shared payments Services manifest.

## 8. Persistence and operator history

The last submitted rollout plan is persisted separately from the live Kubernetes Rollout. This allows the dashboard to recover image, replica count, strategy and canary steps when reopening the configuration form.

Lifecycle actions are recorded with the action name and the returned phase/message. The history endpoint returns recent action records for an application. It is an operator action log, not a complete stream of all Kubernetes or Argo controller events.

## 9. Frontend dashboard and refactor

The dashboard is implemented with React, TypeScript and Vite. It calls the Spring Boot API and polls the selected Rollout approximately every five seconds.

The operator experience includes:
- Application registration and selection.
- Live rollout overview and replica/status information.
- Strategy-aware create/edit form for canary and blue-green.
- Pause, resume, promote, promote-full, abort and retry actions.
- Saved configuration recovery and action history.

The frontend was subsequently refactored from a large application component into smaller feature-oriented components, custom hooks, shared types and utilities. The main areas are applications, rollouts, forms, history, layout and common UI. Vitest and Testing Library provide automated frontend tests for components/hooks/utilities.

## 10. Verification commands

Backend, from `backend/`:

```bash
mvn clean verify
```

Frontend, from `frontend/`:

```bash
npm ci
npm run format:check
npm run lint
npm run typecheck
npm test
npm run build
```

The above are the intended local quality checks. Run them against the current checkout before a release or interview demo and use their actual output as the final verification record.

## 11. Current implementation status

- [x] PostgreSQL-backed application registry.
- [x] Fabric8 integration with the Kubernetes API.
- [x] Create, read and update Argo Rollout custom resources.
- [x] Canary strategy and request validation.
- [x] Traefik traffic-routing resource references and sample manifests.
- [x] Blue-green strategy with active/preview Service references.
- [x] Pause, resume, promote, promote-full, abort and retry.
- [x] Persisted rollout configuration and operator action history.
- [x] React + TypeScript operator dashboard.
- [x] Frontend component/hook/utility refactor.
- [x] Backend and frontend automated test suites are part of the repository.
- [x] Reproducible local setup and demo instructions.

Not implemented / intentionally deferred:
- [ ] Browser-driven end-to-end test automation.
- [ ] Authentication and production-grade authorization.
- [ ] Generic import/deployment of arbitrary existing workloads.
- [ ] Automatic creation of per-application Services and ingress resources.
- [ ] Metrics-based analysis and automated rollback policies.
- [ ] Production deployment, secrets management and hardening.

The project is scoped as a focused operator control plane around Argo Rollouts, not a general-purpose Kubernetes deployment platform.
