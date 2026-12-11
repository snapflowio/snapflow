# Copyright (c) 2026 Snapflow. All rights reserved.
#
# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.
#
# SPDX-License-Identifier: Apache-2.0

FROM golang:1.27.5-alpine@sha256:116c17d8c68fa18fe4d06e6701246279c4640780f2b45d91282fa33b3bc8e3b1 AS rcon-cli

ADD --checksum=sha256:adabbb1c91f5f554af5a98628fcfa43e25185a32daed29031700e8a80caae48a \
	https://github.com/itzg/rcon-cli/archive/refs/tags/1.10.0.tar.gz \
	/tmp/rcon-cli.tar.gz

WORKDIR /src/rcon-cli

RUN tar -xzf /tmp/rcon-cli.tar.gz --strip-components=1 \
	&& go get golang.org/x/text@v0.41.0 \
	&& go mod tidy \
	&& CGO_ENABLED=0 go build -trimpath -ldflags "-s -w" -o /usr/local/bin/rcon-cli .

FROM debian:13.8-slim@sha256:8aa5a7bf5a1955bddbe7d74fcdd0b91ab30e74362a8b73af672b0481b35b44a0

RUN apt-get update \
	&& DEBIAN_FRONTEND=noninteractive apt-get upgrade --yes --no-install-recommends \
	&& DEBIAN_FRONTEND=noninteractive apt-get install --yes --no-install-recommends \
		ca-certificates \
		curl \
		jq \
		xz-utils \
	&& rm -rf /var/lib/apt/lists/*

RUN groupadd --system factorio \
	&& useradd --system --gid factorio --create-home --home-dir /home/factorio \
		--shell /usr/sbin/nologin factorio \
	&& install -d -o factorio -g factorio /opt/factorio /factorio

COPY --from=launcher --chmod=0755 snapflow-launcher.sh /usr/local/lib/snapflow/
COPY --from=launcher --chmod=0755 sf-install sf-run-as /usr/local/bin/
COPY --from=rcon-cli --chmod=0755 /usr/local/bin/rcon-cli /usr/local/bin/
COPY --chmod=0755 rootfs/usr/local/bin/ /usr/local/bin/

ENV FACTORIO_SERVER_URL=https://www.factorio.com/get-download/2.1.25/headless/linux64 \
	FACTORIO_SERVER_SHA256=78da2f5aa99e9e0af7586d6bf82c04aae91165d53036720dabb26e855688f3ae \
	FACTORIO_SERVER_ARCHIVE_DIRECTORY=factorio

STOPSIGNAL SIGTERM

ENTRYPOINT ["sf-run-as", "factorio", "/factorio", "/opt/factorio", "--", "factorio-server"]
