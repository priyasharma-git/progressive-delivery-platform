# Development Log: Progressive Delivery Control Plane

This document records how I set up the project, what I implemented and tested, and the issues I encountered while getting the backend connected to PostgreSQL, Kubernetes, and Argo Rollouts.

I am writing this as a working engineering log. I will extend it as I build and test the remaining rollout lifecycle features.

## 1. Local development environment

I developed and tested the backend locally on Windows using Git Bash.

### Tools and versions

- Java 21 (Eclipse Temurin)
- Maven 3.9.16
- Docker 29.2.1 and Docker Compose 5.0.2
- kubectl 1.34.1
- Minikube
- PostgreSQL 16 (Docker container)
- Spring Boot 3.4.4
- Argo Rollouts

I installed Java 21 alongside my existing Java 17 installation rather than replacing it, because other projects may still depend on Java 17.

I added a small shell script at the repository root to select Java 21 for this project in Git Bash:

```bash
export JAVA_HOME="/c/Program Files/Eclipse Adoptium/jdk-21.0.13.10002-hotspot"
export PATH="$JAVA_HOME/bin:$PATH"
```

I activate it with:

```bash
source .use-java21.sh
```

I start the backend from the `backend` directory with:

```bash
mvn spring-boot:run
```

## 2. PostgreSQL setup

I used Docker Compose to run PostgreSQL 16 locally rather than installing and managing a separate local database service.

The development database configuration is:

- Database: `progressive_delivery`
- Username: `app`
- Password: `app`
- Port: `5432`
- Container: `progressive-delivery-postgres`

The Spring Boot application connects to this database using the datasource configuration in `backend/src/main/resources/application.yml`. Hibernate/JPA creates or updates the development schema using the configured development setting. The application started successfully and persisted registered applications across API requests.

These are local development credentials only; they must be replaced with environment-based secrets for a production deployment.

## 3. Kubernetes and Argo Rollouts setup

I used Minikube as my local Kubernetes cluster. I verified the active context with `kubectl config current-context` and checked that the node was ready with `kubectl get nodes`.

I installed the Argo Rollouts CRD and controller. The initial client-side apply hit the Kubernetes annotation-size limit, so I resolved it with server-side apply:

```bash
kubectl apply --server-side -n argo-rollouts -f https://github.com/argoproj/argo-rollouts/releases/latest/download/install.yaml
```

I verified the CRD and controller pod, then created the `production` namespace for the test application.

## 4. Backend source files I worked with

The backend Java package is under `backend/src/main/java/com/priya/progressivedelivery/`.

### Application registry

- `application/Application.java` — JPA entity representing a registered application.
- `application/ApplicationRepository.java` — Spring Data repository.
- `application/ApplicationService.java` — application registration and lookup logic.
- `application/ApplicationController.java` — REST endpoints for creating, listing, and retrieving applications.

### Rollout integration

- `rollout/RolloutController.java` — REST endpoints for managing a rollout lifecycle.
- `rollout/RolloutService.java` — application lookup, canary-plan validation, and orchestration of rollout operations.
- `rollout/RolloutResourceFactory.java` — builds Argo Rollout custom resources from API requests.
- `rollout/ArgoRolloutClient.java` — abstraction for Argo Rollout operations.
- `rollout/Fabric8ArgoRolloutClient.java` — uses Fabric8 to interact with the Kubernetes API.
- `rollout/RolloutResponse.java` — maps the Kubernetes custom resource into the API response.
- `rollout/RolloutIntegrationException.java` — rollout integration errors.

## 5. What I implemented and verified

### Application registry and initial rollout

I registered `payments-service` in PostgreSQL with namespace `production` and target Rollout name `payments`. The application ID is `ec0a67fb-589f-435e-ab26-b82d7d0b7846`.

I created an Argo Rollout using `nginx:1.27-alpine`, two replicas, and a canary plan with 25%, 50%, and 100% steps. The API returned `201 Created`, and I verified the Rollout and pods in Minikube.

### Live status and validation

I called the backend GET endpoint and verified that it returned live rollout status from Kubernetes, including phase, replica counts, and conditions.

I tested invalid pause duration and decreasing canary weights. Both were rejected with `400 Bad Request`. The service also enforces that the final canary weight is 100%.

### Updating and observing a canary rollout

I implemented PUT on the existing Rollout. The service reads the existing resource, preserves its Kubernetes metadata/resourceVersion, builds the desired manifest, and updates it through Fabric8.

I updated the image to `nginx:1.28-alpine` and watched Argo create a new ReplicaSet. The old ReplicaSet remained available for rollback while Argo progressed through the configured steps. I observed the progression and final healthy state using `kubectl describe rollout`.

The current setup does not configure an ingress or service-mesh traffic router. Therefore, the canary weights are represented by replica counts rather than exact percentage-based request routing. With two replicas, the approximation is coarse.

### Pause and resume

I implemented `POST /pause` and `POST /resume`. These operations read the existing Rollout and update only `spec.paused`, preserving the other spec fields and Kubernetes metadata.

I tested them against a real in-progress rollout using `nginx:1.29-alpine` and 120-second canary pauses. The pause endpoint set `spec.paused=true`; Kubernetes confirmed the value. The resume endpoint cleared it, and Argo continued its configured canary sequence. This also demonstrated the distinction between an automatic timed canary pause and an explicit manual pause.

### Promote and abort

I added endpoints for normal promotion, full promotion, and abort:

- `POST /promote` clears Argo's current `status.pauseConditions`, approving the current canary pause and allowing the next step to run.
- `POST /promote/full` sets `status.promoteFull=true`, asking Argo to skip the remaining steps and fully promote the new revision.
- `POST /abort` sets `status.abort=true`, asking Argo to stop the rollout and return to the stable revision.

These actions update the Rollout status subresource, rather than changing the desired rollout spec. Unit tests cover service delegation; live Minikube integration tests are still pending.

## 6. Current status and next steps

Implemented in the backend:

- [x] PostgreSQL-backed application registry
- [x] Application registration, listing, and retrieval
- [x] Fabric8 Kubernetes API integration
- [x] Create and read Argo Rollout custom resources
- [x] Canary plan validation
- [x] Update an existing Rollout and preserve Kubernetes metadata
- [x] Observe a real canary progression across ReplicaSets
- [x] Pause and resume an in-progress Rollout through the API (live tested)
- [x] Promote, full promote, and abort endpoints (unit tests added; live tests pending)

Remaining project work:

- [ ] Live integration tests for promote, full promote, and abort
- [ ] Persist rollout configuration and operator audit events
- [ ] React operator UI
- [ ] Blue-green workflow
- [ ] End-to-end walkthrough and documentation
