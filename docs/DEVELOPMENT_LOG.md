# Development Log: Progressive Delivery Control Plane

This document records the environment I set up, the backend and dashboard I implemented, and the behaviour I verified against PostgreSQL, Minikube and Argo Rollouts.

## 1. Local development environment

I developed the project on Windows using Git Bash.

- Java 21 (Eclipse Temurin), installed alongside Java 17
- Maven 3.9.16
- Docker 29.2.1 and Docker Compose 5.0.2
- kubectl 1.34.1
- Minikube
- PostgreSQL 16 in Docker
- Spring Boot 3.4.4
- Argo Rollouts

I use a repository-level `.use-java21.sh` script to select the JDK for this project:

```bash
export JAVA_HOME="/c/Program Files/Eclipse Adoptium/jdk-21.0.13.10002-hotspot"
export PATH="$JAVA_HOME/bin:$PATH"
```

I start PostgreSQL from the repository root with `docker compose up -d postgres`, then run the backend from `backend/` using `mvn spring-boot:run`.

## 2. PostgreSQL and Kubernetes setup

I used Docker Compose for PostgreSQL rather than managing a separate Windows database service. The local database is `progressive_delivery`, with development user `app` on port `5432`. These credentials are local-only and should be replaced with environment-based secrets outside development.

I used Minikube as my Kubernetes cluster. I checked the active context and node readiness, installed the Argo Rollouts CRD and controller, and created the `production` namespace for the sample workload.

The first client-side apply of the Argo installation hit Kubernetes' annotation-size limit. I resolved that with server-side apply:

```bash
kubectl apply --server-side -n argo-rollouts -f https://github.com/argoproj/argo-rollouts/releases/latest/download/install.yaml
```

## 3. Backend design

The backend is a Spring Boot REST service using Spring Data JPA for application metadata and Fabric8 to communicate with the Kubernetes API.

Key source files:
- `application/Application.java`: JPA entity for a registered application.
- `application/ApplicationRepository.java`: persistence interface.
- `application/ApplicationService.java`: registration and lookup logic.
- `application/ApplicationController.java`: application registry endpoints.
- `rollout/RolloutController.java`: rollout lifecycle REST endpoints.
- `rollout/RolloutService.java`: validation and orchestration.
- `rollout/RolloutResourceFactory.java`: constructs Argo Rollout custom resources.
- `rollout/ArgoRolloutClient.java`: abstraction over Rollout operations.
- `rollout/Fabric8ArgoRolloutClient.java`: Kubernetes API integration.
- `rollout/RolloutResponse.java`: maps live resource status into the API response.

I kept Argo Rollouts as the execution engine. The backend creates/updates resources and invokes lifecycle operations; it is not a replacement rollout controller.

## 4. Application registry and canary rollout

I registered a sample application named `payments-service` in the `production` namespace, targeting a Rollout named `payments`. The registry stores its metadata in PostgreSQL.

I created the initial Argo Rollout with an Nginx container image, two replicas and a canary plan with 25%, 50% and 100% steps. I verified the resource and pods in Minikube, then called the GET endpoint and confirmed that the backend returned live Kubernetes state, including phase, message, replica counts and conditions.

I tested invalid plans. A zero-second pause was rejected with HTTP 400, decreasing canary weights were rejected, and the service enforces a final weight of 100%.

## 5. Updating an existing Rollout

I implemented PUT for an existing Rollout. The service reads the current resource, creates the desired spec from the incoming plan, preserves Kubernetes metadata/resourceVersion, and submits the update through Fabric8.

I changed the container image and observed Argo create a new ReplicaSet. The old ReplicaSet remained available during progression, allowing Argo to retain the stable revision while the new revision was evaluated. I watched the controller progress through canary steps and complete the rollout.

The update endpoint can return before Argo has finished reconciling the new desired state. I therefore inspected the Rollout resource, events and pods with kubectl rather than treating the immediate HTTP response as proof that deployment had completed.

## 6. Pause, resume, promote and abort

I implemented the lifecycle operations:

- `POST /pause`: sets `spec.paused=true`, preserving the rest of the spec and Kubernetes metadata.
- `POST /resume`: clears the manual pause flag. It does not remove a configured timed canary pause.
- `POST /promote`: clears Argo's current pause condition to approve the current step and continue.
- `POST /promote/full`: sets Argo's `status.promoteFull` flag to skip remaining canary steps and fully promote the revision.
- `POST /abort`: sets Argo's abort status flag and asks the controller to stop the update and return to the stable revision.

I tested manual pause and resume against a live rollout with timed canary pauses. I observed the manual pause flag being set and cleared, and Argo continuing after resume while respecting the remaining timed pause.

I also tested normal promotion, full promotion and abort against Minikube. Normal promotion advanced beyond the current canary pause; full promotion skipped the remaining steps and reached a completed/healthy rollout. For abort, I started a new candidate revision and aborted it while paused. Argo marked the rollout aborted/degraded, scaled down the candidate ReplicaSet, and left both pods from the stable revision running. The Degraded phase represented the aborted rollout, not loss of availability of the stable application.

I deliberately used an invalid image tag during testing to observe a failed candidate, then used a known-good image to exercise abort. This helped me distinguish candidate failure, stable ReplicaSet retention and explicit abort behaviour.

## 7. Automated backend tests

I ran `mvn clean verify` from the backend directory after implementing the lifecycle operations. The backend test suite passed with 12 tests covering application service behaviour, Rollout resource construction, canary validation and rollout service lifecycle operations. Mockito emitted a dynamic-agent warning during tests; it did not cause the build to fail.

## 8. Operator dashboard

I added a React + TypeScript dashboard under `frontend/`, built with Vite. It uses the existing Spring Boot REST API through Vite's development proxy.

The dashboard provides:
- Application registry and application registration.
- Creation and editing of canary rollout plans.
- Live rollout phase, controller message, replica counts, stable/current ReplicaSet identifiers and recent conditions.
- Five-second polling of the selected Rollout.
- Pause, resume, promote-one-step, promote-full and abort controls.
- Explicit confirmation before aborting a rollout.

The dashboard reads API data backed by Kubernetes and sends commands to the existing backend endpoints; it does not simulate rollout state. It labels the replica-based canary limitation rather than presenting the configured weights as request-traffic splitting.

## 9. Current scope and remaining work

Implemented:
- [x] PostgreSQL-backed application registry.
- [x] Fabric8 Kubernetes API integration.
- [x] Create, read and update Argo Rollout custom resources.
- [x] Canary-plan validation.
- [x] Pause, resume, normal promote, promote-full and abort.
- [x] Backend unit tests.
- [x] Live Minikube verification of canary progression, pause/resume, promotion, full promotion and abort.
- [x] React + TypeScript operator dashboard wired to the backend API.
- [x] Application registration and rollout plan management in the dashboard.

Remaining:
- [ ] Run the frontend production build and exercise the dashboard locally against the backend.
- [ ] Add a reproducible end-to-end demo walkthrough and deployment manifests.
- [ ] Add browser-based UI tests.
- [ ] Consider traffic-routing integration and metric analysis as a separate future increment.

The current implementation is canary-focused. Blue-green is not implemented.
