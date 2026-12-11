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

FROM postgres:18.7-trixie@sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328

RUN apt-mark hold "postgresql-$PG_MAJOR" \
	&& apt-get update \
	&& apt-get upgrade -y --no-install-recommends \
	&& rm -rf /var/lib/apt/lists/*

COPY rootfs/ /

RUN chmod 0755 /usr/local/bin/snapflow-postgres-entrypoint \
	&& chmod 0644 /etc/postgresql/snapflow/pg_hba.conf /etc/postgresql/snapflow/pg_ident.conf \
	&& rm /usr/local/bin/gosu

STOPSIGNAL SIGINT

ENTRYPOINT ["snapflow-postgres-entrypoint"]

CMD ["postgres", \
	"-c", "ssl=on", \
	"-c", "ssl_cert_file=/var/lib/postgresql/tls/server.crt", \
	"-c", "ssl_key_file=/var/lib/postgresql/tls/server.key", \
	"-c", "ssl_min_protocol_version=TLSv1.2", \
	"-c", "password_encryption=scram-sha-256", \
	"-c", "hba_file=/etc/postgresql/snapflow/pg_hba.conf", \
	"-c", "ident_file=/etc/postgresql/snapflow/pg_ident.conf"]
