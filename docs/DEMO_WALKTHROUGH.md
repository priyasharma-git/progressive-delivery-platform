# Reproducible Demo Walkthrough

This walkthrough demonstrates the control plane against a local Kubernetes cluster. It covers application registration, canary creation and operations, history, and blue-green promotion. It assumes the repository has been cloned and the local tools listed in the root README are installed.

> **Important:** the control plane sends desired state to Kubernetes; Argo Rollouts reconciles it asynchronously. A successful API response is not proof that the rollout has finished. Use the dashboard and `kubectl` to observe the live result.

## 1. Start the local dependencies

From the repository root, in Git Bash:

```bash
docker compose up -d postgres
kubectl config current-context
kubectl get nodes
```

Install Argo Rollouts if it is not already installed:

```bash
kubectl create namespace argo-rollouts
kubectl apply --server-side -n argo-rollouts -f https://github.com/argoproj/argo-rollouts/releases/download/v1.10.2/install.yaml
kubectl create namespace production
```

If the namespaces already exist, verify them and continue. Check that the controller is ready:

```bash
kubectl get pods -n argo-rollouts
kubectl get crd rollouts.argoproj.io
```

## 2. Start the backend and dashboard

Terminal 1, from the repository root:

```bash
source .use-java21.sh
cd backend
mvn clean verify
mvn spring-boot:run
```

Terminal 2, from the repository root:

```bash
cd frontend
npm ci
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). The Vite development server proxies API requests to the backend at `http://localhost:8080`.

## 3. Prepare the sample Services

The control plane references Kubernetes Services; it does not create them. The sample manifest contains the stable/canary Services required for canary and active/preview Services required for blue-green.

```bash
kubectl apply -f deploy/traffic-routing/payments-services.yaml
kubectl get services -n production
```

The sample application name, namespace and target Rollout name used below must match the manifest conventions:

- Application name / pod label: `payments-service`
- Namespace: `production`
- Target Rollout name: `payments`

The generated sample container listens on port 80, matching the Service target ports.

## 4. Register the application

In the dashboard, choose **Register application** and enter:

| Field | Value |
|---|---|
| Name | `payments-service` |
| Namespace | `production` |
| Target deployment | `payments` |

Submit the form. The application appears in the registry. Registration stores metadata; it does not create the Rollout yet.

You can also register it through the API:

```bash
curl -X POST http://localhost:8080/api/v1/applications \
  -H "Content-Type: application/json" \
  -d '{"name":"payments-service","namespace":"production","targetDeployment":"payments"}'
```

Copy the returned `id`; it is the `APPLICATION_ID` used in the API examples below. In the dashboard, selecting the registered application is sufficient.

## 5. Create a canary rollout

In the selected application's rollout panel, choose **Create rollout**. Use:

| Field | Value |
|---|---|
| Container image | `nginx:1.31-alpine` |
| Desired replicas | `2` |
| Strategy | Canary |
| Step 1 | 25%, pause 30 seconds |
| Step 2 | 50%, pause 60 seconds |
| Step 3 | 100%, pause 30 seconds |

Save the plan. The backend creates the Argo Rollout and stores the submitted configuration.

Equivalent API request:

```bash
curl -X POST "http://localhost:8080/api/v1/applications/$APPLICATION_ID/rollout" \
  -H "Content-Type: application/json" \
  -d '{
    "image":"nginx:1.31-alpine",
    "replicas":2,
    "strategy":"CANARY",
    "steps":[
      {"weight":25,"pauseSeconds":30},
      {"weight":50,"pauseSeconds":60},
      {"weight":100,"pauseSeconds":30}
    ]
  }'
```

Inspect the resource and pods:

```bash
kubectl get rollouts -n production
kubectl describe rollout payments -n production
kubectl get replicasets,pods -n production
```

The dashboard polls the selected rollout and displays the live phase, controller message and replica information.

## 6. Exercise canary lifecycle actions

Use the dashboard controls as the rollout progresses:

1. **Pause:** manually pause the rollout. Confirm the resource reflects `spec.paused: true`.
2. **Resume:** clear the manual pause. A configured timed canary pause is separate and may still need to finish or be promoted.
3. **Promote:** approve the current paused canary step.
4. **Promote full:** on a fresh canary revision, use this to skip remaining canary steps and promote the candidate.
5. **Abort:** on another in-progress candidate revision, abort it. Confirm that Argo marks the rollout aborted and retains the stable revision.
6. **Retry:** retry is available only when the Rollout is marked aborted. It retries the previously desired revision; it does not change the configured image.

For a predictable manual-pause experiment, update the plan to include a longer pause (for example, 300 seconds) at the first step, save it, and use the action controls while the rollout is paused. The exact time at which a controller reaches a step depends on image pulls and pod readiness.

Inspect the resource after each operation:

```bash
kubectl get rollout payments -n production -o yaml
kubectl get replicasets,pods -n production
```

The UI's success notice means the command was accepted by the API; verify the resulting state in the live rollout view.

## 7. Inspect saved configuration and action history

The dashboard's history panel displays recorded operator actions. The corresponding API endpoints are:

```bash
curl "http://localhost:8080/api/v1/applications/$APPLICATION_ID/rollout/configuration"
curl "http://localhost:8080/api/v1/applications/$APPLICATION_ID/rollout/history"
```

Saved configuration is the last plan submitted through the control plane. Live status remains sourced from Kubernetes.

## 8. Demonstrate blue-green

The active and preview Services were applied in step 3. In the rollout plan form, choose **Edit plan** and set:

| Field | Value |
|---|---|
| Container image | `nginx:1.32-alpine` |
| Desired replicas | `2` |
| Strategy | Blue-green |

Save the configuration. The backend updates the existing Rollout with a blue-green strategy that references `payments-active` and `payments-preview`, with automatic promotion disabled.

Equivalent API request:

```bash
curl -X PUT "http://localhost:8080/api/v1/applications/$APPLICATION_ID/rollout" \
  -H "Content-Type: application/json" \
  -d '{
    "image":"nginx:1.32-alpine",
    "replicas":2,
    "strategy":"BLUE_GREEN",
    "steps":[]
  }'
```

Observe the preview revision and Services:

```bash
kubectl describe rollout payments -n production
kubectl get services payments-active payments-preview -n production -o yaml
kubectl get replicasets,pods -n production
```

Because automatic promotion is disabled, the candidate waits for explicit operator approval. Choose **Promote** in the dashboard when the preview is ready. Verify that Argo switches the active Service to the new stable revision.

## 9. Optional: verify actual canary HTTP traffic with Traefik

This is an optional extension to the control-plane demo. It requires Helm and Traefik v3. Follow [the dedicated traffic-routing guide](../deploy/traffic-routing/README.md) to install Traefik, apply the TraefikService and IngressRoute, and obtain the Minikube endpoint.

```bash
kubectl apply -f deploy/traffic-routing/traefik-routing.yaml
minikube service traefik -n traefik --url
```

The sample route expects the Host header `payments.local`. Use two application revisions that return distinguishable responses, send a large request sample through the same Traefik endpoint, and count the responses. Traffic weights are statistical over finite samples; do not expect an exact ratio from a small number of requests. Replica counts alone do not prove request distribution.

## 10. Cleanup

Delete the sample Rollout and Services if you want to reset the Kubernetes portion of the demo:

```bash
kubectl delete rollout payments -n production --ignore-not-found
kubectl delete -f deploy/traffic-routing/payments-services.yaml
kubectl delete -f deploy/traffic-routing/traefik-routing.yaml --ignore-not-found
```

Stop the local application processes with Ctrl+C. Stop PostgreSQL when finished:

```bash
docker compose down
```

To remove the local database volume as well (this permanently deletes the local PostgreSQL data):

```bash
docker compose down -v
```

## Expected demonstration outcome

By the end of the walkthrough, you should be able to show:

- An application registered in the dashboard and persisted in PostgreSQL.
- A live Argo Rollout created from a canary plan.
- Canary progression and manual lifecycle operations reflected by Argo Rollouts.
- Saved configuration and recorded operator action history.
- A blue-green revision waiting for manual promotion, followed by the active Service switch.
- Optionally, real HTTP canary routing through Traefik.

The demo is intentionally local and single-workload. It is not a production deployment recipe.
