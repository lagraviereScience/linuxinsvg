#!/usr/bin/env python3
"""Create or update the Portainer stack "proglinuxinsvg" from compose.yaml.

The Portainer API token is read from a file (default
~/.config/portainer.token) and is never printed, logged or written anywhere.
Before any change, the current stack definition (if any) is saved to the
backup directory; after the change the script waits until Portainer reports
the deployment finished and both containers are healthy.

Usage:
  deploy/portainer-deploy.py --web-image linuxinsvg-web:TAG --relay-image linuxinsvg-relay:TAG
  deploy/portainer-deploy.py --status
"""
import argparse
import datetime
import json
import os
import pathlib
import subprocess
import sys
import time
import urllib.error
import urllib.request

STACK = "proglinuxinsvg"
REPO = pathlib.Path(__file__).resolve().parent.parent


def api(base, token, method, path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(base + path, data=data, method=method,
                                 headers={"X-API-Key": token, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            raw = r.read()
            return json.loads(raw) if raw else None
    except urllib.error.HTTPError as e:
        detail = e.read().decode(errors="replace")[:500]
        sys.exit(f"Portainer API {method} {path} failed: HTTP {e.code}: {detail}")


def local_endpoint(base, token, wanted):
    eps = api(base, token, "GET", "/api/endpoints")
    if wanted is not None:
        return wanted
    local = [e for e in eps if e.get("URL", "").startswith("unix://")]
    if len(local) != 1:
        sys.exit("Cannot pick the local Docker endpoint automatically; pass --endpoint")
    return local[0]["Id"]


def container_health(name):
    out = subprocess.run(["docker", "inspect", name, "--format",
                          "{{.State.Status}} {{if .State.Health}}{{.State.Health.Status}}{{end}}"],
                         capture_output=True, text=True)
    return out.stdout.strip() if out.returncode == 0 else "missing"


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--url", default="http://localhost:9999")
    ap.add_argument("--token-file", default=os.path.expanduser("~/.config/portainer.token"))
    ap.add_argument("--endpoint", type=int)
    ap.add_argument("--web-image")
    ap.add_argument("--relay-image")
    ap.add_argument("--backup-dir", default="/home/mrjay/Desktop/apps/linuxInSVG/backups")
    ap.add_argument("--status", action="store_true")
    args = ap.parse_args()

    token = pathlib.Path(args.token_file).read_text().strip()
    endpoint = local_endpoint(args.url, token, args.endpoint)
    stacks = api(args.url, token, "GET", "/api/stacks")
    existing = next((s for s in stacks if s["Name"] == STACK), None)

    if args.status:
        print(json.dumps({"endpoint": endpoint, "stack": existing and {k: existing.get(k) for k in ("Id", "Name", "Status", "EndpointId", "Env")},
                          "web": container_health("linuxinsvg-web"), "relay": container_health("linuxinsvg-relay")}, indent=1))
        return
    if not (args.web_image and args.relay_image):
        sys.exit("--web-image and --relay-image are required")

    compose = (REPO / "compose.yaml").read_text()
    env = [{"name": "WEB_IMAGE", "value": args.web_image}, {"name": "RELAY_IMAGE", "value": args.relay_image}]
    stamp = datetime.datetime.now().strftime("%Y%m%dT%H%M%S")
    backups = pathlib.Path(args.backup_dir)
    backups.mkdir(parents=True, exist_ok=True)

    if existing:
        if existing["EndpointId"] != endpoint:
            sys.exit(f"Stack {STACK} exists on endpoint {existing['EndpointId']}, not {endpoint}")
        old = api(args.url, token, "GET", f"/api/stacks/{existing['Id']}/file")["StackFileContent"]
        (backups / f"stack-{STACK}-{stamp}-before.yml").write_text(old)
        (backups / f"stack-{STACK}-{stamp}-before.env.json").write_text(json.dumps(existing.get("Env") or [], indent=1))
        api(args.url, token, "PUT", f"/api/stacks/{existing['Id']}?endpointId={endpoint}",
            {"stackFileContent": compose, "env": env, "prune": True, "pullImage": False})
        stack_id = existing["Id"]
        print(f"updated stack {STACK} (id {stack_id}) on endpoint {endpoint}")
    else:
        created = api(args.url, token, "POST", f"/api/stacks/create/standalone/string?endpointId={endpoint}",
                      {"name": STACK, "stackFileContent": compose, "env": env})
        stack_id = created["Id"]
        print(f"created stack {STACK} (id {stack_id}) on endpoint {endpoint}")
    (backups / f"stack-{STACK}-{stamp}-deployed.yml").write_text(compose)
    (backups / f"stack-{STACK}-{stamp}-deployed.env.json").write_text(json.dumps(env, indent=1))

    # Portainer answers before "docker compose up" has finished.
    deadline = time.time() + 300
    while time.time() < deadline:
        s = api(args.url, token, "GET", f"/api/stacks/{stack_id}")
        statuses = s.get("DeploymentStatus") or []
        last = statuses[-1] if statuses else {}
        if last.get("Status") == 4:
            sys.exit(f"Portainer reports a failed deployment: {last.get('Message', '')[:300]}")
        web, relay = container_health("linuxinsvg-web"), container_health("linuxinsvg-relay")
        if last.get("Status", 1) == 1 and web == "running healthy" and relay == "running healthy":
            print(f"healthy: web={web} relay={relay}")
            return
        time.sleep(3)
    sys.exit(f"timed out: web={container_health('linuxinsvg-web')} relay={container_health('linuxinsvg-relay')}")


if __name__ == "__main__":
    main()
