# Versioned demo application

This tiny HTTP server responds with its release version and pod hostname, so requests can be counted by version during a canary rollout.

## Build two versions

Run from the repository root:

```bash
docker build --build-arg RELEASE_VERSION=v1 -t payments-demo:v1 ./demo/versioned-app
docker build --build-arg RELEASE_VERSION=v2 -t payments-demo:v2 ./demo/versioned-app
```

For Minikube, make the images available to its Docker daemon before deploying:

```bash
minikube image load payments-demo:v1
minikube image load payments-demo:v2
```

## Create the stable revision

Register the application in the control plane with:
- Name: `payments-service`
- Namespace: `production`
- Target Rollout name: `payments`

Create its first rollout with image `payments-demo:v1`, two replicas, and a canary plan. Wait until Argo reports the rollout Healthy. This is the stable v1 revision.

## Start the v2 canary

Edit the plan and change the image to `payments-demo:v2`. Use a first step of 25% with a pause of 0 seconds (an indefinite manual pause), followed by 50% and 100% steps.

Apply the Traefik stable/canary Services and weighted IngressRoute described in [the traffic-routing guide](../../deploy/traffic-routing/README.md). Confirm the canary is paused at the first 25% step before measuring.

## Count real HTTP responses

Get the Traefik service URL:

```bash
minikube service traefik -n traefik --url
```

Then send 1,000 requests through the same ingress endpoint:

```bash
bash scripts/measure-canary-traffic.sh http://<MINIKUBE_TRAEFIK_URL> payments.local 1000
```

The script expects response bodies containing `version=v1` and `version=v2`. At a 25% canary weight, results should approach 75% v1 and 25% v2 over a sufficiently large sample. Weighted round-robin is statistical; do not claim an exact 750/250 split from a finite sample.

After recording the result, promote or abort the rollout from the dashboard.
