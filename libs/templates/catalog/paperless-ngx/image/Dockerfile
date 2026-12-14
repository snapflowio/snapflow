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

FROM ghcr.io/paperless-ngx/paperless-ngx:3.6.0@sha256:1b19c2776eac9188d3ce2dde9795ef97260c190ba8ad5abf77a3f8a74e2125d0

RUN apt-get update \
	&& DEBIAN_FRONTEND=noninteractive apt-get upgrade --yes --no-install-recommends \
	&& DEBIAN_FRONTEND=noninteractive apt-get install --yes --no-install-recommends valkey-server \
	&& rm -rf /var/lib/apt/lists/* \
	&& python3 -m pip install --no-cache-dir --root-user-action=ignore django==5.2.20 \
	&& python3 -m pip uninstall --yes --root-user-action=ignore pip

COPY rootfs/ /

RUN chmod 0755 /etc/s6-overlay/s6-rc.d/svc-valkey/run

ENV PAPERLESS_REDIS=redis://127.0.0.1:6379
