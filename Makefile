# Linux in SVG — build, test and deployment entry points.
# Heavy steps (kernel, root file system, browser tests) run in Docker.

CACHE ?= $(CURDIR)/build/cache
SVG := build/svg/linux.svg

.PHONY: all deps bios kernel rootfs image svg site test test-unit test-relay test-boot test-browser images deploy clean help

all: svg site ## Build everything (kernel, root fs, SVG, website)

help: ## List targets
	@grep -E '^[a-z-]+:.*## ' $(MAKEFILE_LIST) | awk -F':.*## ' '{printf "  %-14s %s\n", $$1, $$2}'

deps: ## Install pinned Node.js dependencies
	npm ci --no-audit --no-fund
	cd relay && npm ci --no-audit --no-fund

bios: ## Fetch and verify SeaBIOS and the VGA BIOS
	emulator/fetch-bios.sh

kernel: ## Build Linux 6.8.12 (Docker)
	linux/kernel/build-kernel.sh $(CACHE)

rootfs: ## Build the Debian root file system tarball (Docker)
	linux/rootfs/build-rootfs.sh

image: build/rootfs/rootfs.tar ## Pack the root file system into LXFS
	python3 packaging/rootfs/pack-rootfs.py build/rootfs/rootfs.tar build/rootfs/rootfs.lxfs

build/rootfs/rootfs.tar:
	linux/rootfs/build-rootfs.sh

build/kernel/bzImage:
	linux/kernel/build-kernel.sh $(CACHE)

build/bios/seabios.bin:
	emulator/fetch-bios.sh

build/rootfs/rootfs.lxfs: build/rootfs/rootfs.tar packaging/rootfs/pack-rootfs.py
	python3 packaging/rootfs/pack-rootfs.py build/rootfs/rootfs.tar build/rootfs/rootfs.lxfs

svg: build/bios/seabios.bin build/kernel/bzImage build/rootfs/rootfs.lxfs ## Assemble build/svg/linux.svg
	node packaging/svg/build-svg.mjs

site: ## Render the website into website/dist
	node website/build.mjs

test: test-unit test-relay ## Fast tests (unit, relay, SVG artifact)

test-unit: ## Unit tests and static SVG checks
	node --test tests/unit/*.test.mjs

test-relay: ## Relay unit and end-to-end tests
	cd relay && npm test

test-boot: ## Boot the VM in v86 under Node.js and run commands
	node tests/boot/node-boot.mjs

test-browser: ## Playwright tests in Chromium, Firefox and WebKit (Docker)
	scripts/test-browser.sh

images: ## Build the production Docker images
	scripts/build-images.sh

deploy: ## Create the network and deploy the Portainer stack (see docs)
	deploy/create-network.sh
	@echo "Then: deploy/portainer-deploy.py --web-image ... --relay-image ..."

clean: ## Remove build outputs (keeps the download cache)
	rm -rf build/svg build/kernel build/rootfs website/dist test-results
