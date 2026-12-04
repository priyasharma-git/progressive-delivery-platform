# Architecture

## Control plane and canary traffic routing

```mermaid
flowchart TD
  UI[React + TypeScript dashboard] -->|REST /api/v1| API[Spring Boot control plane]
  API --> DB[(PostgreSQL application registry)]
  API -->|Fabric8 Kubernetes client| K8S[Kubernetes API]
  K8S --> ARGO[Argo Rollouts controller]
  ARGO --> RS[Stable and canary ReplicaSets]
  RS --> PODS[Application pods]
  TRAEFIK[Traefik IngressRoute] --> WEIGHTED[TraefikService weighted router]
  WEIGHTED --> STABLE[Stable Service]
  WEIGHTED --> CANARY[Canary Service]
  STABLE --> PODS
  CANARY --> PODS
  ARGO -. updates service selectors and traffic weights .-> WEIGHTED
```

## Blue-green

```mermaid
flowchart TD
  API[Spring Boot control plane] --> K8S[Kubernetes API]
  K8S --> ARGO[Argo Rollouts controller]
  ARGO --> RS[Stable and preview ReplicaSets]
  RS --> ACTIVE[Active Service]
  RS --> PREVIEW[Preview Service]
  USER[Operator] -->|promote| API
  ARGO -->|switch active service| ACTIVE
```

PostgreSQL stores application registration and rollout configuration. Kubernetes remains authoritative for live rollout state; the Argo Rollouts controller performs reconciliation. The control plane does not implement a competing deployment controller.
