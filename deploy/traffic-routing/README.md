# Local Traefik canary traffic routing

This example configures real HTTP traffic splitting for the `payments` Rollout in the `production` namespace. It assumes the registered application has target Rollout name `payments`, application label `payments-service`, and the application listens on HTTP port 80.

## 1. Install Traefik v3 with its Kubernetes CRD provider

Install Helm if it is not already available, then:

```bash
helm repo add traefik https://traefik.github.io/charts
helm repo update
kubectl create namespace traefik
helm upgrade --install traefik traefik/traefik --namespace traefik \
  --set providers.kubernetesCRD.enabled=true \
  --set ports.web.expose.default=true \
  --wait
```

Argo Rollouts' Traefik integration expects the Traefik v3 API group `traefik.io/v1alpha1`.

## 2. Apply the stable/canary Services and Traefik route

```bash
kubectl apply -f deploy/traffic-routing/payments-services.yaml
kubectl apply -f deploy/traffic-routing/traefik-routing.yaml
```

The two Services initially select the application's pods. Argo Rollouts updates their selectors to the stable and canary ReplicaSet hashes during reconciliation. Do not manually add weights to the TraefikService: Argo Rollouts owns those weights.

## 3. Configure the Rollout

The control plane generates these references for a Rollout named `payments`:

- Stable Service: `payments-stable`
- Canary Service: `payments-canary`
- TraefikService: `payments-traffic`

The Rollout's `spec.strategy.canary.trafficRouting.traefik.weightedTraefikServiceName` points to the TraefikService. Its `setWeight` steps now control HTTP request distribution, not just replica proportions.

## 4. Reach the endpoint on Minikube

```bash
minikube service traefik -n traefik --url
```

Use the returned URL with the required Host header:

```bash
curl -H "Host: payments.local" http://<MINIKUBE_TRAEFIK_URL>/
```

## 5. Verify routing

Deploy distinguishable application versions that both listen on port 80 and return a version identifier in their response. Pause the rollout at the 25% canary step, then send a large sample through the same Traefik endpoint and count stable versus canary responses.

Weighted round-robin is statistical; a finite sample should be close to 75/25, not assumed to be exactly 750/250. The HTTP response itself must identify which version served it. Do not use the dashboard's replica counts as evidence of request distribution.

## Notes

- This example is deliberately scoped to the `payments` sample workload and namespace. The control plane derives Service names from each Rollout name; equivalent Services and Traefik resources must exist for other applications.
- The demo application listens on port 80. Services use numeric `targetPort: 80` so they work with both the existing nginx container (which listens on port 80 despite its old `containerPort: 8080` declaration) and newly generated demo Rollouts (which declare port 80).
- Traefik's CRDs must be installed before applying `TraefikService` and `IngressRoute` resources.
- This is local development configuration, not a production-hardened ingress setup.
