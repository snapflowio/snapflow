# Copyright (c) 2026 Snapflow. All rights reserved.
#
# Snapflow is licensed under the GNU Affero General Public License v3.0.
# You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
#
# SPDX-License-Identifier: AGPL-3.0

FROM debian:trixie-20261104-slim@sha256:a72b4433de1cf7d6bae0c4cee74d0547f58601a643b3375f070c51600d63b6b2 AS build

RUN apt-get update \
  && apt-get install -y --no-install-recommends \
    bc bison ca-certificates flex gcc git libc6-dev libelf-dev libssl-dev make perl \
  && rm -rf /var/lib/apt/lists/*

ARG TARGETARCH
ARG KERNEL_SOURCE_TAG=ch-6.12.8-kernel-3.0-202605291
ARG KERNEL_SOURCE_COMMIT=d9e2d4643911a73cdb04165508889ea492be91fc
ARG KERNEL_BUILD_JOBS

COPY --chmod=0755 images/guest-kernel/build-guest-kernel.sh /usr/local/bin/build-guest-kernel
COPY images/guest-kernel/config /usr/local/share/guest-kernel/config
RUN build-guest-kernel /usr/local/share/guest-kernel/config /out

FROM scratch

COPY --from=build /out/kernel /kernel
COPY --from=build /out/kernel-version /kernel-version
