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

The Spring Boot application connects to this database using the datasource configuration in:

- `backend/src/main/resources/application.yml`

Hibernate/JPA creates or updates the development schema using the configured development setting. The application started successfully and persisted registered applications across API requests.

These are local development credentials only; they must be replaced with environment-based secrets for a production deployment.

## 3. Kubernetes and Argo Rollouts setup

I used Minikube as my local Kubernetes cluster.

I checked the active context with:

```bash
kubectl config current-context
```

I verified that the node was ready with:

```bash
kubectl get nodes
```

At first, the Minikube cluster was unavailable, so Kubernetes API operations from the backend could not work. I started Minikube and waited until its node reported `Ready`. I then restarted the Spring Boot backend so the Fabric8 Kubernetes client could initialize against the working kubeconfig.

### Installing Argo Rollouts

I first tried installing the Argo Rollouts controller with the standard manifest:

```bash
kubectl apply -n argo-rollouts -f https://github.com/argoproj/argo-rollouts/releases/latest/download/install.yaml
```

The CRD creation failed because the client-side apply operation hit the Kubernetes annotation-size limit. I resolved this by using server-side apply:

```bash
kubectl apply --server-side -n argo-rollouts -f https://github.com/argoproj/argo-rollouts/releases/latest/download/install.yaml
```

I verified the installation with:

```bash
kubectl get crd rollouts.argoproj.io
kubectl get pods -n argo-rollouts
```

The Rollout CRD was registered and the Argo Rollouts controller pod reached `Running`.

I created the namespace used for the test application:

```bash
kubectl create namespace production
```

## 4. Backend source files I worked with

The backend Java package is under:

`backend/src/main/java/com/priya/progressivedelivery/`

### Application registry

- `application/Application.java` — JPA entity representing a registered application.
- `application/ApplicationRepository.java` — Spring Data repository.
- `application/ApplicationService.java` — application registration and lookup logic.
- `application/ApplicationController.java` — REST endpoints for creating, listing, and retrieving applications.
- `application/CreateApplicationRequest.java` — request validation.
- `application/ApplicationResponse.java` — API response model.

### Rollout integration

- `rollout/RolloutController.java` — REST endpoints for creating and reading a rollout.
- `rollout/RolloutService.java` — application lookup, canary-plan validation, and orchestration of the rollout operation.
- `rollout/CreateRolloutRequest.java` — rollout request model and validation constraints.
- `rollout/CanaryStepRequest.java` — individual canary step model.
- `rollout/RolloutResourceFactory.java` — builds the Argo Rollout custom resource manifest from the request.
- `rollout/ArgoRolloutClient.java` — abstraction for Argo Rollout operations.
- `rollout/Fabric8ArgoRolloutClient.java` — uses the Fabric8 Kubernetes client to create and read Rollout custom resources.
- `rollout/RolloutResponse.java` — maps the Kubernetes custom resource into the API response.
- `rollout/RolloutIntegrationException.java` — rollout integration errors.

### Configuration and error handling

- `config/KubernetesConfiguration.java` — configures the Fabric8 Kubernetes client.
- `common/GlobalExceptionHandler.java` — translates application exceptions and request-validation errors into API responses.
- `backend/src/main/resources/application.yml` — Spring Boot, datasource, and JPA configuration.

## 5. What I implemented and verified

### Application registration

I started the Spring Boot backend and registered an application through the REST API. I then listed and retrieved the application to verify that the record was persisted in PostgreSQL.

The test application was:

- Name: `payments-service`
- Namespace: `production`
- Target deployment name: `payments`
- Application ID: `ec0a67fb-589f-435e-ab26-b82d7d0b7846`

### Creating an Argo Rollout

I sent a rollout request through the backend with:

- Image: `nginx:1.27-alpine`
- Replicas: `2`
- Canary weights: `25`, `50`, and `100`
- Pause duration: `10` seconds at each step

The API returned `201 Created`. I then checked Kubernetes and confirmed that the `payments` Rollout resource existed and its two pods were running.

### Reading live rollout status

I called the backend GET endpoint:

```text
GET /api/v1/applications/{applicationId}/rollout
```

It returned `200 OK` and live status read from the Kubernetes Rollout resource, including:

- Phase: `Healthy`
- Replicas: `2`
- Ready replicas: `2`
- Available replicas: `2`
- Completed, Healthy, and Available conditions: `True`

This verified the read path through Spring Boot, the Fabric8 client, and the Kubernetes API.

### Validating canary plans

I tested an invalid pause duration of zero. The API returned `400 Bad Request` with a field validation error stating that `pauseSeconds` must be at least 1.

I also tested a decreasing weight sequence (`50 → 25 → 100`). The service rejected it with `400 Bad Request` and the message:

`Canary weights must be strictly increasing`

The service also enforces that the final canary weight is 100%.

## 6. Important learning: initial deployment is not a canary upgrade

The first Rollout creation established the initial healthy version. It did **not** demonstrate a live 25% canary traffic shift.

Argo Rollouts does not execute the canary progression in the same way on initial creation as it does when an existing rollout is updated to a new version. Also, the current generated Rollout manifest defines canary steps but does not configure a traffic-routing integration such as an ingress or service mesh provider.

Without traffic routing, Argo's basic canary behavior approximates weights by adjusting the number of old and new replicas. With only two replicas, that approximation is coarse and cannot represent every percentage accurately.

I therefore treat the initial deployment as proof that the control plane can create and observe an Argo Rollout—not as proof that a real traffic-splitting canary upgrade has been completed.

## 7. Issues encountered and how I resolved them

| Issue | What I observed | How I resolved or diagnosed it |
|---|---|---|
| Wrong rollout API path | Requests to guessed paths returned `404`. | I checked `RolloutController.java` and used its actual nested route: `/api/v1/applications/{applicationId}/rollout`. |
| Minikube unavailable | The Kubernetes node/API was not ready. | I started Minikube, verified the node reached `Ready`, and restarted the backend. |
| Argo CRD installation failed | Client-side apply hit the annotation-size limit for CRDs. | I re-applied the official install manifest with `--server-side`. |
| No rollout status in the initial create response | The create response initially had an empty status. | I queried the resource again after the Argo controller reconciled it; the GET endpoint returned its live status. |
| Initial deployment looked like a canary | The Rollout had canary steps, but only its first version existed. | I checked the Argo Rollout behavior and distinguished initial deployment from an update between versions. |

## 8. Current status and next implementation steps

At the time of writing, the following are implemented and manually verified:

- [x] Spring Boot application registry backed by PostgreSQL
- [x] Application registration, listing, and retrieval
- [x] Kubernetes API integration through Fabric8
- [x] Create Argo Rollout custom resources from canary plans
- [x] Read live rollout status from Kubernetes
- [x] Validate canary weights and pause durations

The following remain to be implemented and tested:

- [ ] Update an existing Rollout to a new image and demonstrate an actual canary progression
- [ ] Promote, pause, and abort actions
- [ ] Persist rollout configuration and operator audit events
- [ ] React operator UI
- [ ] Kind-based end-to-end walkthrough

I will update this document as I implement and verify each remaining feature. I will only mark a feature complete after testing it, not merely because its code has been added.
