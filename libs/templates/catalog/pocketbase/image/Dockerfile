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

FROM alpine:3.24.4@sha256:f59abe656b692d901e184be3445e084786602108599d2a51d229c0f5a48c71bf AS download

ADD --checksum=sha256:1e36956cd0bffa047fc62974cb42d190964eb33658952c9dbf9bd3aa3d5b3d2f \
	https://ganigeorgiev.com/meta/pocketbase/pocketbase/download/v0.43.1/pocketbase_0.43.1_linux_amd64.zip \
	/tmp/pocketbase.zip

RUN unzip -q /tmp/pocketbase.zip pocketbase -d /opt/pocketbase

FROM alpine:3.24.4@sha256:f59abe656b692d901e184be3445e084786602108599d2a51d229c0f5a48c71bf

RUN apk upgrade --no-cache \
	&& apk add --no-cache ca-certificates setpriv \
	&& addgroup -S pocketbase \
	&& adduser -S -D -H -G pocketbase -h /pb -s /sbin/nologin pocketbase \
	&& install -d -o pocketbase -g pocketbase /pb/data

COPY --from=download --chmod=0755 /opt/pocketbase/pocketbase /usr/local/bin/pocketbase
COPY --from=launcher --chmod=0755 snapflow-launcher.sh /usr/local/lib/snapflow/
COPY --from=launcher --chmod=0755 sf-run-as /usr/local/bin/
COPY --chmod=0755 rootfs/usr/local/bin/ /usr/local/bin/

STOPSIGNAL SIGTERM

ENTRYPOINT ["sf-run-as", "pocketbase", "/pb/data", "--", "pocketbase-server"]
