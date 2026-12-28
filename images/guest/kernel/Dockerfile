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
ARG WSL_KERNEL_SOURCE_TAG=linux-msft-wsl-6.18.68.2
ARG WSL_KERNEL_SOURCE_COMMIT=973583ffa754d182305783311dfd0635c68f53a5
ARG KERNEL_BUILD_JOBS
ARG KERNEL_HYPERVISOR

COPY --chmod=0755 images/guest/kernel/build-guest-kernel.sh /usr/local/bin/build-guest-kernel
COPY images/guest/kernel/config /usr/local/share/guest-kernel/config
COPY images/guest/kernel/patches /usr/local/share/guest-kernel/patches
RUN build-guest-kernel /usr/local/share/guest-kernel/config /usr/local/share/guest-kernel/patches /build/linux /out

FROM nvidia/cuda:13.5.0-devel-ubuntu24.04@sha256:d3fa71793540a2b76ab227ee00016e754da2758b7a51b49bc8a72543af5a8bc2 AS gpu-clean

COPY images/platform/gpu/clean/clean.cu /src/clean.cu
RUN mkdir /out \
  && nvcc -O3 -std=c++17 -c -o clean.o $(printf -- '-gencode=arch=compute_%s,code=sm_%s ' 75 75 86 86 89 89 120 120) /src/clean.cu \
  && g++ -static-libstdc++ -static-libgcc -Wl,--gc-sections -Wl,--strip-all -o /out/gpu-clean clean.o \
    -L/usr/local/cuda/lib64 -lcudart_static -lpthread -ldl -lrt

FROM build AS gpu-modules

RUN apt-get update \
  && apt-get install -y --no-install-recommends kmod xz-utils zstd \
  && rm -rf /var/lib/apt/lists/*

ARG NVIDIA_DRIVER_VERSION=620.85.02
ADD --checksum=sha256:7e4d8a1e690ca3d4b9bd5650d19450b864ef970eb4d0a8b3a74dfcb84395e534 \
  https://download.nvidia.com/XFree86/Linux-x86_64/${NVIDIA_DRIVER_VERSION}/NVIDIA-Linux-x86_64-${NVIDIA_DRIVER_VERSION}.run /tmp/nvidia.run
COPY --chmod=0755 images/platform/gpu/build-driver-disk.sh /usr/local/bin/build-driver-disk
RUN build-driver-disk /tmp/nvidia.run /build/linux /out/gpu
COPY --from=gpu-clean /out/gpu-clean /out/gpu/bin/gpu-clean

FROM scratch AS gpu

COPY --from=gpu-modules /out/gpu /

FROM scratch AS kernel

COPY --from=build /out/kernel /kernel
COPY --from=build /out/kernel-version /kernel-version
