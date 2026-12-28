# Copyright (c) 2026 Snapflow. All rights reserved.
#
# Snapflow is licensed under the GNU Affero General Public License v3.0.
# You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
#
# SPDX-License-Identifier: AGPL-3.0

FROM docker:29.10.2-cli@sha256:58be15472bcf1c174d3aac1364b098f164c27a27649ab8768cacc0193acae3af AS cli

FROM alpine:3.25.1@sha256:deacde40308b959536d03736c06b3d40e090189155a25fe244ec5c606cf9dc2e AS engine

ARG TARGETARCH
ARG DOCKER_VERSION=29.10.2

RUN case "${TARGETARCH}" in \
        amd64) docker_arch=x86_64; docker_sha256="6813af07af22b513006ef8c5a06ce9de8e19342274fdd300999ebd11ef5501d9" ;; \
        arm64) docker_arch=aarch64; docker_sha256="99b00c61e432feedd1c723fb95c9d8b639e7d46948d527346764f467611d205f" ;; \
        *) echo "unsupported architecture: ${TARGETARCH}" >&2; exit 1 ;; \
    esac \
    && wget -q -O /tmp/docker.tgz \
        "https://download.docker.com/linux/static/stable/${docker_arch}/docker-${DOCKER_VERSION}.tgz" \
    && echo "${docker_sha256}  /tmp/docker.tgz" | sha256sum -c - \
    && mkdir /out \
    && tar -xzf /tmp/docker.tgz -C /out --strip-components 1 --no-same-owner --exclude docker/ctr

FROM alpine:3.25.1@sha256:deacde40308b959536d03736c06b3d40e090189155a25fe244ec5c606cf9dc2e

RUN apk upgrade --no-cache \
    && apk add --no-cache ca-certificates iptables

COPY --from=engine --chmod=0755 /out/ /usr/local/bin/
COPY --from=cli \
    /usr/local/libexec/docker/cli-plugins/docker-compose \
    /usr/local/libexec/docker/cli-plugins/docker-compose
