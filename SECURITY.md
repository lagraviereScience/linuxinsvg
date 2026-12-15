# Security policy

`linux.svg` is an executable program, and the deployment runs a network relay
that anyone can reach. Security reports are welcome.

## Reporting

Please report vulnerabilities privately through GitHub's
[private vulnerability reporting](https://github.com/lagraviereScience/linuxinsvg/security/advisories/new)
for this repository rather than in a public issue. Include the affected
component (SVG runtime, relay, web server configuration, build), steps to
reproduce and the impact.

## Scope

In scope:

- Escaping the browser-side design: the SVG doing anything beyond its
  documented behaviour (for example reaching other origins, persisting data,
  leaking terminal contents).
- The relay: reaching private, loopback or link-local addresses, ports other
  than those configured, bypassing origin, rate or size limits, or crashing it.
- The web server configuration and the Docker images.

Out of scope:

- Vulnerabilities inside the guest (Linux 6.8.12, Debian packages) that do
  not cross the emulator boundary: the guest is a disposable sandbox in which
  the visitor is already root.
- Rate-limited use of the relay within its documented policy.

## Design

The threat model, Content Security Policy, relay controls and logging are
described in [docs/11-security-model.md](docs/11-security-model.md).
