# Progressive Delivery Control Plane

A small control plane for configuring and operating progressive deployments through **Argo Rollouts**.

The platform deliberately delegates rollout orchestration, replica management, and traffic progression to Argo Rollouts. This service provides an application-facing API, stores desired configuration and audit history, and exposes operator actions. Kubernetes/Argo remains the source of truth for live rollout status.

## Current status

**Milestone 1 — Application registry (in progress)**

- [x] Spring Boot backend foundation
- [x] PostgreSQL persistence
- [x] Register and retrieve applications
- [x] Request validation and consistent API errors
- [x] Unit tests for application service
- [ ] Kubernetes client adapter
- [ ] Create and inspect Argo Rollout resources
- [ ] Canary strategy configuration
- [ ] Promote, pause, and abort actions
- [ ] Rollout event/audit history
- [ ] React operator UI

## Architecture direction

```text
Operator UI / API client
        |
        v
Spring Boot control plane ------ PostgreSQL
        |
        v
Kubernetes API
        |
        v
Argo Rollouts controller ------ metrics provider (later)
        |
        v
Application workloads
```

**Ownership boundaries**

- PostgreSQL stores registered applications, rollout configuration, and operator/audit history.
- Argo Rollouts owns the execution and progression of a rollout.
- Kubernetes/Argo status is authoritative for runtime state; the control plane must not invent or independently advance it.
- The control plane will issue explicit promote, pause, and abort commands and report asynchronous status.

## Repository layout

```text
backend/
  src/main/java/com/priya/progressivedelivery/
    application/       # Application registration API and persistence
    common/            # API errors and exception mapping
  src/test/
docker-compose.yml     # Local PostgreSQL
```

## Run locally

Requirements: Java 21, Maven 3.9+, and Docker Compose.

Start PostgreSQL:

```bash
docker compose up -d postgres
```

Run the backend:

```bash
cd backend
mvn spring-boot:run
```

The API listens on `http://localhost:8080`.

Run tests:

```bash
cd backend
mvn test
```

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

Returns `201 Created` with the persisted application, including its generated UUID.

Names and namespaces are validated as lowercase Kubernetes DNS labels. An application name must be unique within its namespace.

### List applications

`GET /api/v1/applications`

### Get an application

`GET /api/v1/applications/{id}`

Validation failures return `400`, duplicate registrations return `409`, and unknown application IDs return `404`.

## Design decisions

1. **Start with one deployment target per registered application.** This keeps the first integration slice small.
2. **Use PostgreSQL for durable configuration, not live rollout state.** Runtime state will be read from Kubernetes.
3. **Keep Kubernetes integration behind an adapter.** Application registration should not depend on a reachable cluster.
4. **Start with canary only.** Blue-green and automated metric analysis are intentionally out of the first milestone.
