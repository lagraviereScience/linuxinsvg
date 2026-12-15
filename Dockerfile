# Linux in SVG production web image: the website, the documentation and the
# generated linux.svg, served by unprivileged nginx on port 8080.
#
# linux.svg and its manifest are build artifacts (make svg): they must exist
# in build/svg/ before "docker build". The kernel and root file system
# builds need Docker themselves, so they are not repeated in here.

# --- Stage 1: render the website ---------------------------------------------
FROM node:22-alpine@sha256:2dcba0c1231f6aeb65339ab6c76a46f4c1e5f697de5a48243abdcbf50edbc498 AS site
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund --ignore-scripts
COPY docs ./docs
COPY website ./website
COPY build/svg/manifest.json ./build/svg/manifest.json
RUN node website/build.mjs

# --- Stage 2: precompress the VM for transfer --------------------------------
FROM node:22-alpine@sha256:2dcba0c1231f6aeb65339ab6c76a46f4c1e5f697de5a48243abdcbf50edbc498 AS svg
WORKDIR /out
COPY build/svg/linux.svg build/svg/manifest.json ./
RUN gzip -9 -k -n linux.svg && ls -l

# --- Stage 3: runtime ---------------------------------------------------------
FROM nginxinc/nginx-unprivileged:1.31.7-alpine@sha256:b5047b9b76845eac124358373c6852377c52e4b05834a47647e955dd91cb8f1e
ARG VERSION=0.0.0
ARG COMMIT=unknown
LABEL org.opencontainers.image.title="linuxinsvg-web" \
      org.opencontainers.image.description="Linux in SVG: website, documentation and the standalone linux.svg virtual machine" \
      org.opencontainers.image.source="https://github.com/lagraviereScience/linuxinsvg" \
      org.opencontainers.image.licenses="MIT" \
      org.opencontainers.image.version="$VERSION" \
      org.opencontainers.image.revision="$COMMIT"
COPY deploy/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=site --chown=root:root --chmod=a=rX /src/website/dist/ /usr/share/nginx/html/
COPY --from=svg --chown=root:root --chmod=a=r /out/linux.svg /out/linux.svg.gz /out/manifest.json /usr/share/nginx/html/
USER 101
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD ["wget", "-q", "-O", "/dev/null", "http://127.0.0.1:8080/healthz"]
STOPSIGNAL SIGQUIT
