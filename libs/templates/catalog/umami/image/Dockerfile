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

FROM ghcr.io/umami-software/umami:3.5.1@sha256:3a7d6bc4a873db874c0674fd38cddb2507d416dc7beccacd19e2d196d02222a0

USER root

RUN apk add --no-cache postgresql18 postgresql18-contrib setpriv

COPY --chmod=0755 rootfs/usr/local/bin/ /usr/local/bin/

ENV PATH=/usr/libexec/postgresql18:$PATH \
	PGDATA=/var/lib/postgresql/data \
	DATABASE_URL=postgresql://umami@localhost/umami?host=/run/postgresql \
	DISABLE_TELEMETRY=1

STOPSIGNAL SIGTERM

ENTRYPOINT ["snapflow-umami"]
