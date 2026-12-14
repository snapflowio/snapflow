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

FROM debian:13.8-slim@sha256:8aa5a7bf5a1955bddbe7d74fcdd0b91ab30e74362a8b73af672b0481b35b44a0

RUN apt-get update \
	&& DEBIAN_FRONTEND=noninteractive apt-get upgrade --yes --no-install-recommends \
	&& DEBIAN_FRONTEND=noninteractive apt-get install --yes --no-install-recommends \
		ca-certificates \
		curl \
		unzip \
	&& rm -rf /var/lib/apt/lists/*

RUN groupadd --system terraria \
	&& useradd --system --gid terraria --create-home --home-dir /home/terraria \
		--shell /usr/sbin/nologin terraria \
	&& install -d -o terraria -g terraria /opt/terraria /data

COPY --from=launcher --chmod=0755 snapflow-launcher.sh /usr/local/lib/snapflow/
COPY --from=launcher --chmod=0755 sf-console sf-console-run sf-install sf-run-as /usr/local/bin/
COPY --chmod=0755 rootfs/usr/local/bin/ /usr/local/bin/

ENV TERRARIA_SERVER_URL=https://terraria.org/api/download/pc-dedicated-server/terraria-server-1462.zip \
	TERRARIA_SERVER_SHA256=51a1f96c9f2c781cfaa28bd2467d4d11427fad3da90c3e6d21984ba6278deb80 \
	TERRARIA_SERVER_ARCHIVE_DIRECTORY=1462/Linux

STOPSIGNAL SIGTERM

ENTRYPOINT ["sf-run-as", "terraria", "/data", "/opt/terraria", "--", "terraria-server"]
