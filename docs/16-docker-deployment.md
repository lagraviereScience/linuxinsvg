# Docker deployment

## Images

| Image | Base | Contents | User | Size |
| --- | --- | --- | --- | --- |
| `linuxinsvg-web:<version>-<commit>` | `nginxinc/nginx-unprivileged:1.31.7-alpine` (digest-pinned) | Website, documentation, `linux.svg`, `linux.svg.gz`, `manifest.json`, nginx configuration | `101` (nginx) | about 140 MB |
| `linuxinsvg-relay:<version>-<commit>` | `node:22-alpine` (digest-pinned) | Relay source and its one dependency | `node` | about 170 MB |

The web image is multi-stage: Node.js renders the site, gzip precompresses
the SVG (47 MB → 33.5 MB on the wire, served with `gzip_static`), and only
static files are copied into the nginx image. `linux.svg` is built before
`docker build` (`make svg`), because its kernel and root file system builds
need Docker themselves.

```sh
make svg
scripts/build-images.sh        # prints WEB_IMAGE=… and RELAY_IMAGE=…
```

## The stack

`compose.yaml` follows the Compose specification and defines the stack
`proglinuxinsvg`:

| Service | Container | Network | Limits | Health check |
| --- | --- | --- | --- | --- |
| `web` | `linuxinsvg-web` | `linuxsvg_ingress` | 256 MB, 2 CPUs, 256 PIDs | `GET /healthz` |
| `relay` | `linuxinsvg-relay` | `linuxsvg_ingress` | 512 MB, 2 CPUs, 128 PIDs, 8192 files | `GET /healthz` |

Both run with a read-only root file system, `cap_drop: ALL`,
`no-new-privileges`, rotated JSON logs and `restart: unless-stopped`. nginx
writes only to a 32 MB tmpfs. No port is published on the host.

## Traefik routing

| Router | Rule | Service | Port |
| --- | --- | --- | --- |
| `linuxsvg` | ``Host(`linuxsvg.lagraviere.science`)`` | `linuxsvg` (web) | 8080 |
| `linuxsvg-relay` (priority 100) | ``Host(…) && (PathPrefix(`/wisp/`) \|\| Path(`/dns-query`))`` | `linuxsvg-relay` | 8080 |

Both use the `websecure` entry point and the existing `myresolver`
certificate resolver (Let's Encrypt, HTTP challenge). The proxy's global
entry-point middlewares (CrowdSec, HSTS) and its HTTP→HTTPS redirect apply as
to every other site; no authentication middleware is attached.

## Network

The host gives every application its own ingress network inside
172.16.0.0/16. `deploy/create-network.sh` creates `linuxsvg_ingress`
(172.16.33.0/24, label `project=linuxinsvg`) and attaches the running
Traefik container to it with `docker network connect` (no restart). The
labels carry `traefik.docker.network=linuxsvg_ingress`.

To survive Traefik redeployments, the network is also declared in Traefik's
own stack definition (two lines: an external network and an entry in the
`traefik` service's networks). Applying that change recreates the Traefik
container; on 2026-12-15 this interrupted all sites behind it for about 30
seconds. Backups of the definition before and after the change are kept in
`backups/traefik-stack7-*/`.

## Deploying through Portainer

Portainer cannot build images from a path on the host, so images are built
locally and the stack is deployed from `compose.yaml` through the Portainer
API:

```sh
deploy/create-network.sh
deploy/portainer-deploy.py --web-image linuxinsvg-web:<tag> --relay-image linuxinsvg-relay:<tag>
deploy/portainer-deploy.py --status
```

The script picks the local Docker endpoint, saves the current stack
definition (if any) to the backup directory, creates or updates the stack
with the image tags as stack variables, waits for Portainer's deployment
status and for both containers to be healthy. The API token is read from
`~/.config/portainer.token` and never printed or stored.

## Persistent data

The application keeps no state at run time: the VM lives in visitors'
browsers. The host directory `/home/mrjay/Desktop/apps/linuxInSVG` holds
deployment data:

| Directory | Contents |
| --- | --- |
| `artifacts/` | Released `linux.svg` files and manifests, one directory per version |
| `backups/` | Stack definitions before and after each deployment, pre-deployment state, rollback notes |
| `cache/` | Build downloads (kernel tarball) |
| `logs/` | Deployment and acceptance-test logs |
| `state/` | The currently deployed image tags |

## Updating

```sh
git pull && make all && make test
scripts/build-images.sh
deploy/portainer-deploy.py --web-image … --relay-image …
```

## Removing

Delete the stack `proglinuxinsvg` in Portainer, remove the two
`linuxsvg_ingress` lines from Traefik's stack definition (or
`docker network disconnect linuxsvg_ingress traefik` for a removal without
restarting Traefik), then `docker network rm linuxsvg_ingress`. Nothing else on the host depends on
the application.
