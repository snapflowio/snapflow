# Copyright (c) 2026 Snapflow. All rights reserved.
#
# Snapflow is licensed under the GNU Affero General Public License v3.0.
# You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
#
# SPDX-License-Identifier: AGPL-3.0

FROM golang:1.27.4-bookworm@sha256:4fa7c968ba93f1635670522dbb01a2c78150443e1385746924566079f36570ea AS build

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
    -o /out/snapflow-guest ./apps/guest/cmd/snapflow-guest

FROM scratch

COPY --from=build --chmod=0755 /out/snapflow-guest /components/snapflow-guest
