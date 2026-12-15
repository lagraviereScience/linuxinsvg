#!/usr/bin/env bash
# Create the application's ingress network and attach Traefik to it, without
# restarting Traefik. Idempotent. Follows the host's per-application network
# convention (explicit /24 inside 172.16.0.0/16, label project=...).
set -euo pipefail
NET=linuxsvg_ingress
SUBNET=172.16.33.0/24
GATEWAY=172.16.33.1
TRAEFIK=${TRAEFIK_CONTAINER:-traefik}

if docker network inspect "$NET" >/dev/null 2>&1; then
  have="$(docker network inspect "$NET" --format '{{range .IPAM.Config}}{{.Subnet}}{{end}}')"
  [ "$have" = "$SUBNET" ] || { echo "$NET exists with subnet $have, expected $SUBNET" >&2; exit 1; }
  echo "$NET already exists ($SUBNET)"
else
  if docker network ls -q | xargs docker network inspect --format '{{range .IPAM.Config}}{{.Subnet}}{{end}}' | grep -qx "$SUBNET"; then
    echo "subnet $SUBNET is already used by another network" >&2; exit 1
  fi
  docker network create --driver bridge --subnet "$SUBNET" --gateway "$GATEWAY" \
    --label project=linuxinsvg "$NET"
fi

if docker inspect "$TRAEFIK" --format '{{range $k, $v := .NetworkSettings.Networks}}{{$k}} {{end}}' | tr ' ' '\n' | grep -qx "$NET"; then
  echo "$TRAEFIK is already attached to $NET"
else
  docker network connect "$NET" "$TRAEFIK"
  echo "attached $TRAEFIK to $NET (live, no restart)"
fi
