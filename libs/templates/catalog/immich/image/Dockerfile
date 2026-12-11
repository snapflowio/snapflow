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

FROM ghcr.io/immich-app/immich-server:v3.4.2@sha256:fc880c1bf665b4aab1e74c15e56ab871225989cd546536e6b77e771869af06bd

ENV PG_MAJOR=17

ADD --checksum=sha256:a5a93caae2493c9a9fe7370affebe1a63441208fc499e50d2a26b636d52ded8e \
	https://github.com/pgsty/vchord/releases/download/1.5.0/postgresql-17-vchord_1.5.0-1_amd64.deb \
	/tmp/vchord.deb

RUN install -d /etc/postgresql-common \
	&& printf 'create_main_cluster = false\n' >/etc/postgresql-common/createcluster.conf \
	&& printf 'Package: *\nPin: release n=testing\nPin-Priority: 100\n' \
		>/etc/apt/preferences.d/snapflow-testing \
	&& apt-get update \
	&& DEBIAN_FRONTEND=noninteractive apt-get install --yes --no-install-recommends ca-certificates \
	&& apt-get update \
	&& DEBIAN_FRONTEND=noninteractive apt-get upgrade --yes --no-install-recommends \
	&& DEBIAN_FRONTEND=noninteractive apt-get install --yes --no-install-recommends \
		"postgresql-$PG_MAJOR" \
		"postgresql-$PG_MAJOR-pgvector" \
		valkey-server \
		/tmp/vchord.deb \
	&& rm -rf /var/lib/apt/lists/* /tmp/vchord.deb /etc/apt/preferences.d/snapflow-testing \
		/usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx

COPY --chmod=0755 rootfs/usr/local/bin/ /usr/local/bin/

ENV PGDATA=/var/lib/postgresql/$PG_MAJOR/data \
	DB_HOSTNAME=127.0.0.1 \
	DB_PORT=5432 \
	DB_USERNAME=postgres \
	DB_DATABASE_NAME=immich \
	REDIS_HOSTNAME=127.0.0.1 \
	REDIS_PORT=6379

STOPSIGNAL SIGTERM

ENTRYPOINT ["tini", "--", "snapflow-immich-entrypoint"]

CMD []
