# syntax=docker/dockerfile:1.23@sha256:2780b5c3bab67f1f76c781860de469442999ed1a0d7992a5efdf2cffc0e3d769

FROM golang:1.27.4-bookworm@sha256:4fa7c968ba93f1635670522dbb01a2c78150443e1385746924566079f36570ea AS go-tools

ARG GOFUMPT_VERSION=v0.12.0
ARG GOVULNCHECK_VERSION=v1.9.0
ARG GOW_VERSION=3b8e4d082711cd6f5ce5139450fcb3d01613c546
ARG GOPLS_VERSION=v0.24.0
ARG DELVE_VERSION=v1.27.2

RUN --mount=type=cache,target=/go/pkg/mod \
    --mount=type=cache,target=/root/.cache/go-build \
  GOBIN=/out go install mvdan.cc/gofumpt@"${GOFUMPT_VERSION}" \
  && GOBIN=/out go install golang.org/x/vuln/cmd/govulncheck@"${GOVULNCHECK_VERSION}" \
  && GOBIN=/out go install github.com/mitranim/gow@"${GOW_VERSION}" \
  && GOBIN=/out go install golang.org/x/tools/gopls@"${GOPLS_VERSION}" \
  && GOBIN=/out go install github.com/go-delve/delve/cmd/dlv@"${DELVE_VERSION}"

FROM alpine:3.24@sha256:f59abe656b692d901e184be3445e084786602108599d2a51d229c0f5a48c71bf AS erofs-utils

COPY --chmod=0755 scripts/build-erofs-utils.sh /usr/local/bin/build-erofs-utils
RUN build-erofs-utils /out

FROM scratch AS downloads

ARG MOON_VERSION=2.6.5
ARG MOON_SHA256=29b4bae3242c7bb65232227ae21a9996dba2d2d21871fe5bb946cbc88695ef20
ARG CODEX_VERSION=0.169.0
ARG CODEX_SHA256=3b8ed091149cc63a59046b9f094bcfa21cdb4dda15ede441ce369bcee4a71ba0
ARG HELM_VERSION=4.3.2
ARG HELM_SHA256=d1c0278d46beab79582d7e50f5b3dc206944ba8e577cde618513fd07daa53983
ARG PGDG_SIGNER_SHA256=0144068502a1eddd2a0280ede10ef607d1ec592ce819940991203941564e8e76
ARG DOCKER_SIGNER_SHA256=1500c1f56fa9e26b9b8f42452a553675796ade0807cdce11975eb98170b3a570

ADD --unpack=true --checksum=sha256:${MOON_SHA256} \
  https://github.com/moonrepo/moon/releases/download/v${MOON_VERSION}/moon_cli-x86_64-unknown-linux-gnu.tar.xz /moon/
ADD --unpack=true --checksum=sha256:${CODEX_SHA256} \
  https://github.com/openai/codex/releases/download/rust-v${CODEX_VERSION}/codex-package-x86_64-unknown-linux-musl.tar.gz /codex/
ADD --unpack=true --checksum=sha256:${HELM_SHA256} \
  https://get.helm.sh/helm-v${HELM_VERSION}-linux-amd64.tar.gz /helm/
ADD --checksum=sha256:${PGDG_SIGNER_SHA256} \
  https://www.postgresql.org/media/keys/ACCC4CF8.asc /keyrings/pgdg.asc
ADD --checksum=sha256:${DOCKER_SIGNER_SHA256} \
  https://download.docker.com/linux/debian/gpg /keyrings/docker.asc

FROM mcr.microsoft.com/devcontainers/base:trixie@sha256:38f9e6c291f054e3c868d95a5477cbfcf76c0fa7c218dda65dc6aa3fbfe06871

ARG DEBIAN_FRONTEND=noninteractive
ARG PNPM_VERSION=11.28.9
ARG DOCKER_VERSION=29.9.3
ARG CONTAINERD_VERSION=2.4.2-4
ARG DOCKER_BUILDX_VERSION=0.39.0-1
ARG DOCKER_COMPOSE_VERSION=5.7.1-1

COPY --chmod=0644 --from=downloads /keyrings/ /etc/apt/keyrings/

RUN echo "deb [signed-by=/etc/apt/keyrings/pgdg.asc] http://apt.postgresql.org/pub/repos/apt trixie-pgdg main" \
    > /etc/apt/sources.list.d/pgdg.list \
  && echo "deb [signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/debian trixie stable" \
    > /etc/apt/sources.list.d/docker.list \
  && apt-get update \
  && apt-get install -y --no-install-recommends \
    acl \
    binfmt-support \
    ca-certificates \
    cmake \
    curl \
    e2fsprogs \
    ethtool \
    gnupg \
    iptables \
    jq \
    kmod \
    libgtk-3-0t64 \
    libx11-dev \
    libxext-dev \
    libxi-dev \
    libxinerama-dev \
    libxrandr-dev \
    libxtst-dev \
    musl-tools \
    pciutils \
    postgresql-client-17 \
    procps \
    qemu-user-static \
    redis-tools \
    shellcheck \
    tcpdump \
    uidmap \
    xauth \
    xfsprogs \
    xvfb \
    "docker-ce=5:${DOCKER_VERSION}-1~debian.13~trixie" \
    "docker-ce-cli=5:${DOCKER_VERSION}-1~debian.13~trixie" \
    "containerd.io=${CONTAINERD_VERSION}~debian.13~trixie" \
    "docker-buildx-plugin=${DOCKER_BUILDX_VERSION}~debian.13~trixie" \
    "docker-compose-plugin=${DOCKER_COMPOSE_VERSION}~debian.13~trixie" \
  && rm -rf /var/lib/apt/lists/* \
  && sed -i 's/^disabled_plugins = .*/disabled_plugins = ["cri", "io.containerd.snapshotter.v1.erofs"]/' \
    /etc/containerd/config.toml \
  && usermod -aG docker vscode

COPY --from=node:26.13.1-trixie-slim@sha256:abe7e5a82b61a8ef67b315b85497c9e65173387ccf2f4a029248184b8e020be5 /usr/local/bin/node /usr/local/bin/node
COPY --from=node:26.13.1-trixie-slim@sha256:abe7e5a82b61a8ef67b315b85497c9e65173387ccf2f4a029248184b8e020be5 /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/npm
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
  && ln -s ../lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx \
  && npm install --global --no-fund --no-audit "pnpm@${PNPM_VERSION}" \
  && npm cache clean --force

COPY --from=golangci/golangci-lint:v2.15.0@sha256:fbfcfd12a6f8d7f1b97b3362ca80fc2a244d46863148c73cb88e7793af96c481 /usr/bin/golangci-lint /usr/local/bin/
COPY --from=registry.k8s.io/kubectl:v1.37.2@sha256:fe049faa65ae483ac200009a949a68fa4c9985daea12c9cb1195c9c7965301fc /bin/kubectl /usr/local/bin/
COPY --from=ghcr.io/fluxcd/flux-cli:v2.10.0@sha256:1a5178b1770052d6e88ab1c7c8434c5ac9bca8a8ab984dcaf6b9df31814ce9f2 /usr/local/bin/flux /usr/local/bin/
COPY --from=ghcr.io/yannh/kubeconform:v0.8.0@sha256:faffaf43f95aa6425306e1ab8d6fcad72acb9049158f38e574c085ea1ec0f64e /kubeconform /usr/local/bin/
COPY --from=ghcr.io/opentofu/opentofu:1.13.10-minimal@sha256:5c6cef27227e50060139fec7122c83d14088b5dd2677162545f0e699e1f6196c /usr/local/bin/tofu /usr/local/bin/
COPY --from=aquasec/trivy:0.76.2@sha256:8f6bb947dbc528902e11f2f5be52f7b519f6a39d5d148f41166f2040499768fb /usr/local/bin/trivy /usr/local/bin/
COPY --from=mikefarah/yq:4.54.3@sha256:7834187596ad56fd5a81436114e0b0b9dd54c91bb43946d1f7145b2be5f9c3d2 /usr/bin/yq /usr/local/bin/
COPY --from=openbao/openbao:2.7.2@sha256:5046911075e137e154ce49ab051502f4ec7cf367d484ae4a4dce665d9b90561f /usr/bin/bao /usr/local/bin/
COPY --from=ghcr.io/foundry-rs/foundry:v1.9.0@sha256:3a392c18f9b16e665e932de159fb6fa9ed972c4b4352f2f76a1a8c7ca9b57d39 /usr/local/bin/forge /usr/local/bin/cast /usr/local/bin/anvil /usr/local/bin/chisel /usr/local/bin/
COPY --from=ghcr.io/astral-sh/uv:0.13.10@sha256:a3ea1357342c1a4bf9a0c53a3deb1b55379aefa037338d8113d5771efa01774f /uv /uvx /usr/local/bin/
COPY --from=moby/buildkit:v0.35.0@sha256:aa632b921ef07411d2cb77292cd34213d4f7b384001d6fceef1e1f25bf9752bb /usr/bin/buildctl /usr/local/bin/
COPY --from=downloads /moon/moon_cli-x86_64-unknown-linux-gnu/moon /moon/moon_cli-x86_64-unknown-linux-gnu/moonx /usr/local/bin/
COPY --from=downloads /helm/linux-amd64/helm /usr/local/bin/
COPY --from=downloads /codex/ /opt/codex/
COPY --from=go-tools /usr/local/go /usr/local/go
COPY --from=go-tools /out/ /usr/local/bin/
COPY --from=erofs-utils /out/mkfs.erofs /usr/local/bin/
COPY --chmod=0755 scripts/gui-run.sh /usr/local/bin/gui-run

RUN ln -s /opt/codex/bin/codex /usr/local/bin/codex \
  && systemctl mask \
    getty.target \
    console-getty.service \
    systemd-pstore.service \
    apt-daily.timer \
    apt-daily-upgrade.timer \
    e2scrub_all.timer \
    e2scrub_reap.service \
    fstrim.timer \
  && ln -s /dev/null /etc/tmpfiles.d/x11.conf \
  && install -d /etc/systemd/journald.conf.d \
  && printf '[Journal]\nReadKMsg=no\n' > /etc/systemd/journald.conf.d/container.conf \
  && install -d -o vscode -g vscode \
    /home/vscode/go/pkg/mod \
    /home/vscode/.cache/go-build \
    /home/vscode/.cache/go-tmp \
    /home/vscode/.cache/npm \
    /home/vscode/.cache/tmp \
    /home/vscode/.local/bin \
    /home/vscode/.local/share/pnpm/store \
    /home/vscode/.local/state/snapflow \
    /home/vscode/.t3 \
  && chown -R vscode:vscode \
    /home/vscode/.cache \
    /home/vscode/.local \
    /home/vscode/go

ENV PATH="/usr/local/go/bin:/home/vscode/.local/bin:/home/vscode/.local/share/pnpm:/home/vscode/.local/share/pnpm/bin:${PATH}"
ENV container=docker

RUN printf 'export PATH="%s"\n' "${PATH}" > /etc/profile.d/00-snapflow-path.sh

WORKDIR /workspaces/snapflow
STOPSIGNAL SIGRTMIN+3
CMD ["/sbin/init"]
