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
  if [[ "${body}" == *"version=${CANARY_VERSION}"* ]]; then
    ((canary+=1))
  elif [[ "${body}" == *"version=${STABLE_VERSION}"* ]]; then
    ((stable+=1))
  else
    ((unknown+=1))
  fi
done

awk -v total="${REQUESTS}" -v stable="${stable}" -v canary="${canary}" -v unknown="${unknown}" \
  -v stable_version="${STABLE_VERSION}" -v canary_version="${CANARY_VERSION}" 'BEGIN {
  printf "Requests: %d\nStable (%s): %d (%.2f%%)\nCanary (%s): %d (%.2f%%)\nUnknown: %d\n",
    total, stable_version, stable, stable*100/total,
    canary_version, canary, canary*100/total, unknown
}'
