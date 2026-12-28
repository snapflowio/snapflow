# Copyright (c) 2026 Snapflow. All rights reserved.
#
# Snapflow is licensed under the GNU Affero General Public License v3.0.
# You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
#
# SPDX-License-Identifier: AGPL-3.0

FROM node:26-trixie-slim@sha256:e6bedef217677b276c591795e169840edd9096dbf13f29df8ef8d1856b8820bc AS node

FROM docker:29.10.2-cli@sha256:58be15472bcf1c174d3aac1364b098f164c27a27649ab8768cacc0193acae3af AS docker

FROM python:3.15-slim-trixie@sha256:65a65fc7b30b06cb6df4930fd4650697cb23f4c2698ab81fc87e4b031bc36928 AS rootfs

ARG DEBIAN_FRONTEND=noninteractive

COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules /usr/local/lib/node_modules
COPY --from=docker /usr/local/bin/docker /usr/local/bin/docker
COPY --from=docker /usr/local/libexec/docker/cli-plugins /usr/local/libexec/docker/cli-plugins

# hadolint ignore=DL3008
RUN apt-get update \
    && apt-get upgrade -y --no-install-recommends \
    && apt-get install -y --no-install-recommends \
        bind9-dnsutils \
        ca-certificates \
        curl \
        git \
        iputils-ping \
        less \
        libatomic1 \
        libcap2-bin \
        openssh-client \
        procps \
        ripgrep \
        sudo \
        zsh \
    && setcap cap_net_raw+p /usr/bin/ping \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/* /var/cache/apt/* /var/cache/debconf/*-old /var/lib/dpkg/*-old \
        /var/log/apt /var/log/alternatives.log /var/log/dpkg.log

RUN python3 -m pip install --no-cache-dir --no-compile --root-user-action=ignore --upgrade pip==26.3 setuptools==84.2.1 \
    && python3 -m pip install --no-cache-dir --no-compile --root-user-action=ignore \
        pipx==1.18.16 \
        uv==0.13.8 \
        requests==2.34.2 \
    && python3 -m compileall -q -j 0 /usr/local/lib/python3.15 \
    && rm -rf /root/.cache /root/.python_history /root/.wget-hsts

ENV NPM_CONFIG_UPDATE_NOTIFIER=false \
    NPM_CONFIG_FUND=false \
    NPM_CONFIG_AUDIT=false \
    NPM_CONFIG_CACHE=/tmp/npm-cache

RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
    && ln -s ../lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx \
    && npm install -g npm@12.2.2 \
    && npm install -g \
        typescript@6.0.3 \
        tsx@4.23.16 \
    && rm -rf /root/.npm /tmp/npm-cache /tmp/node-compile-cache

RUN useradd --create-home --uid 1000 --user-group --shell /usr/bin/zsh snapflow \
    && touch /home/snapflow/.zshrc \
    && chown snapflow:snapflow /home/snapflow/.zshrc \
    && echo "snapflow ALL=(ALL) NOPASSWD:ALL" > /etc/sudoers.d/91-snapflow \
    && chmod 0440 /etc/sudoers.d/91-snapflow \
    && visudo --check --quiet

FROM scratch

# hadolint ignore=DL3067
COPY --from=rootfs / /

ENV LANG=C.UTF-8 \
    NPM_CONFIG_PREFIX=/home/snapflow/.npm-global \
    PATH=/home/snapflow/.npm-global/bin:/home/snapflow/.local/bin:/usr/local/bin:/usr/local/sbin:/usr/sbin:/usr/bin:/sbin:/bin

HEALTHCHECK NONE

# hadolint ignore=DL3066
USER snapflow

ENTRYPOINT [ "sleep", "infinity" ]
