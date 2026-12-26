# Copyright (c) 2026 Snapflow. All rights reserved.
#
# Snapflow is licensed under the GNU Affero General Public License v3.0.
# You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
#
# SPDX-License-Identifier: AGPL-3.0

FROM golang:1.27.5-bookworm@sha256:d4287285014a0f2664e06158c254c19ac707abbdc2120e66cf6a5b6b6d29ed8f AS tool

WORKDIR /src
COPY apps/snapflow ./apps/snapflow
COPY libs/api-client-go ./libs/api-client-go
COPY libs/common-go ./libs/common-go
COPY libs/contracts-go ./libs/contracts-go
COPY libs/microvm-go ./libs/microvm-go
COPY libs/tunnel-go ./libs/tunnel-go

ARG TARGETARCH
RUN --mount=type=cache,target=/root/.cache/go-build \
    CGO_ENABLED=0 GOOS=linux GOARCH="${TARGETARCH}" go build \
    -C apps/snapflow -trimpath -ldflags="-s -w" \
    -o /out/machine-benchmark ./cmd/machine-benchmark

FROM nvidia/cuda:13.5.0-devel-ubuntu24.04@sha256:d3fa71793540a2b76ab227ee00016e754da2758b7a51b49bc8a72543af5a8bc2 AS helper

WORKDIR /src
COPY images/platform/benchmark/gemm/gemm.cu ./gemm.cu
RUN mkdir /out \
    && nvcc -O3 -std=c++17 -arch=sm_75 -c -o gemm.o gemm.cu \
    && g++ -static-libstdc++ -static-libgcc -Wl,--gc-sections -Wl,--strip-all -o /out/gpu-gemm gemm.o \
        -L/usr/local/cuda/lib64 -lcublas_static -lcublasLt_static -lculibos -lcudart_static -lpthread -ldl -lrt

FROM scratch AS gpu-helper
COPY --from=helper /out/gpu-gemm /gpu-gemm

FROM debian:trixie-20261104-slim@sha256:a72b4433de1cf7d6bae0c4cee74d0547f58601a643b3375f070c51600d63b6b2

RUN apt-get update \
    && apt-get upgrade -y --no-install-recommends \
    && apt-get install -y --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY --from=tool --chmod=0755 /out/machine-benchmark /usr/local/bin/machine-benchmark
COPY --from=helper --chmod=0755 /out/gpu-gemm /usr/local/bin/gpu-gemm
