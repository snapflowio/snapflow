# Copyright (c) 2026 Snapflow. All rights reserved.
#
# Snapflow is licensed under the GNU Affero General Public License v3.0.
# You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
#
# SPDX-License-Identifier: AGPL-3.0

FROM golang:1.27.5-bookworm@sha256:d4287285014a0f2664e06158c254c19ac707abbdc2120e66cf6a5b6b6d29ed8f AS build

WORKDIR /src
COPY apps/guest ./apps/guest
COPY libs/common-go ./libs/common-go
COPY libs/computer-use ./libs/computer-use
COPY libs/microvm-go ./libs/microvm-go
COPY libs/tunnel-go ./libs/tunnel-go

RUN go work init \
    ./apps/guest \
    ./libs/common-go \
    ./libs/computer-use \
    ./libs/microvm-go \
    ./libs/tunnel-go

ARG VERSION=0.0.0-dev
ARG TARGETARCH
RUN --mount=type=cache,target=/root/.cache/go-build \
    CGO_ENABLED=0 GOOS=linux GOARCH="${TARGETARCH}" go build \
    -trimpath \
    -ldflags="-s -w -X main.version=${VERSION}" \
    -o /out/snapflow-guest ./apps/guest/cmd/snapflow-guest \
    && CGO_ENABLED=0 GOOS=linux GOARCH="${TARGETARCH}" go build \
    -trimpath \
    -ldflags="-s -w" \
    -o /out/askpass ./apps/guest/cmd/snapflow-git-askpass

FROM alpine:3.24@sha256:f59abe656b692d901e184be3445e084786602108599d2a51d229c0f5a48c71bf AS fallback-shell

# hadolint ignore=DL3018
RUN apk add --no-cache build-base linux-headers

ARG BUSYBOX_VERSION=1.37.0
ADD --checksum=sha256:3311dff32e746499f4df0d5df04d7eb396382d7e108bb9250e7b519b837043a4 \
    https://busybox.net/downloads/busybox-${BUSYBOX_VERSION}.tar.bz2 /tmp/busybox.tar.bz2

WORKDIR /src
RUN tar -xjf /tmp/busybox.tar.bz2 --strip-components=1 \
    && make defconfig \
    && sed -i \
        -e 's/^# CONFIG_STATIC is not set$/CONFIG_STATIC=y/' \
        -e 's/^# CONFIG_FEATURE_PREFER_APPLETS is not set$/CONFIG_FEATURE_PREFER_APPLETS=y/' \
        -e 's/^# CONFIG_FEATURE_SH_STANDALONE is not set$/CONFIG_FEATURE_SH_STANDALONE=y/' \
        -e 's/^CONFIG_TC=y$/# CONFIG_TC is not set/' \
        -e 's/^CONFIG_SHA1_HWACCEL=y$/# CONFIG_SHA1_HWACCEL is not set/' \
        -e 's/^CONFIG_SHA256_HWACCEL=y$/# CONFIG_SHA256_HWACCEL is not set/' \
        .config \
    && make oldconfig </dev/null \
    && grep -qx 'CONFIG_STATIC=y' .config \
    && grep -qx 'CONFIG_FEATURE_PREFER_APPLETS=y' .config \
    && grep -qx 'CONFIG_FEATURE_SH_STANDALONE=y' .config \
    && ! grep -q '^CONFIG_SHA1_HWACCEL=y' .config \
    && make -j"$(nproc)" busybox \
    && install -D --strip busybox /out/busybox

FROM alpine:3.24@sha256:f59abe656b692d901e184be3445e084786602108599d2a51d229c0f5a48c71bf AS git

# hadolint ignore=DL3018
RUN apk add --no-cache \
    brotli-static \
    build-base \
    c-ares-dev \
    ca-certificates-bundle \
    curl-dev \
    curl-static \
    libidn2-static \
    libpsl-static \
    libunistring-static \
    linux-headers \
    nghttp2-static \
    nghttp3-static \
    ngtcp2-static \
    openssl-dev \
    openssl-libs-static \
    pkgconf \
    zlib-dev \
    zlib-static \
    zstd-static

ARG GIT_VERSION=2.56.1
ADD --checksum=sha256:f0b0bf89264b9bd2e1c640363e7529643989da76281600473c50745cd34a607f \
    https://www.kernel.org/pub/software/scm/git/git-${GIT_VERSION}.tar.xz /tmp/git.tar.xz

WORKDIR /src
RUN tar -xJf /tmp/git.tar.xz --strip-components=1 \
    && make -j"$(nproc)" \
        CFLAGS="-Os -static" \
        LDFLAGS="-static" \
        CURL_LDFLAGS="-Wl,--allow-multiple-definition $(pkg-config --static --libs libcurl)" \
        prefix=/usr \
        sysconfdir=/etc \
        NO_EXPAT=1 \
        NO_GETTEXT=1 \
        NO_PERL=1 \
        NO_PYTHON=1 \
        NO_REGEX=NeedsStartEnd \
        NO_RUST=1 \
        NO_TCLTK=1 \
        git git-remote-http \
    && install -D --strip --target-directory=/out git git-remote-http \
    && ln -s git-remote-http /out/git-remote-https \
    && install -m 0644 /etc/ssl/certs/ca-certificates.crt /out/ca-certificates.crt

FROM scratch

COPY --from=build --chmod=0755 /out/snapflow-guest /components/snapflow-guest
COPY --from=fallback-shell --chmod=0755 /out/busybox /tools/busybox
COPY --from=git /out /tools/git
COPY --from=build --chmod=0755 /out/askpass /tools/git/askpass
