#!/usr/bin/env bash
set -euo pipefail

URL="${1:?Usage: $0 <traefik-url> [host] [requests]}"
HOST="${2:-payments.local}"
REQUESTS="${3:-1000}"
CANARY_VERSION="${CANARY_VERSION:-v2}"
STABLE_VERSION="${STABLE_VERSION:-v1}"

stable=0
canary=0
unknown=0

for ((i=1; i<=REQUESTS; i++)); do
  body="$(curl --fail --silent --show-error -H "Host: ${HOST}" "${URL}")"
  case "${body}" in
    *"version=${CANARY_VERSION}"*) ((canary+=1)) ;;
    *"version=${STABLE_VERSION}"*) ((stable+=1)) ;;
    *) ((unknown+=1)) ;;
  esac
done

awk -v total="${REQUESTS}" -v stable="${stable}" -v canary="${canary}" -v unknown="${unknown}" 'BEGIN {
  printf "Requests: %d\nStable (%s): %d (%.2f%%)\nCanary (%s): %d (%.2f%%)\nUnknown: %d\n",
    total, ENVIRON["STABLE_VERSION"], stable, stable*100/total,
    ENVIRON["CANARY_VERSION"], canary, canary*100/total, unknown
}'
