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

FROM debian:13.8-slim@sha256:8aa5a7bf5a1955bddbe7d74fcdd0b91ab30e74362a8b73af672b0481b35b44a0 AS rcon-cli

ADD --checksum=sha256:715a9fa3dcc3df598f8331ef4325005e90bc3bee606f38ba4a6f6697818c30ca \
	https://github.com/itzg/rcon-cli/releases/download/1.10.0/rcon-cli_1.10.0_linux_amd64.tar.gz \
	/tmp/rcon-cli.tar.gz
RUN tar -xzf /tmp/rcon-cli.tar.gz -C /usr/local/bin rcon-cli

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
