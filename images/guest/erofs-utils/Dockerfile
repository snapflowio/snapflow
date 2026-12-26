# Copyright (c) 2026 Snapflow. All rights reserved.
#
# Snapflow is licensed under the GNU Affero General Public License v3.0.
# You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
#
# SPDX-License-Identifier: AGPL-3.0

FROM alpine:3.24@sha256:f59abe656b692d901e184be3445e084786602108599d2a51d229c0f5a48c71bf AS build

COPY --chmod=0755 .devcontainer/scripts/build-erofs-utils.sh /usr/local/bin/build-erofs-utils
RUN build-erofs-utils /out

FROM alpine:3.24@sha256:f59abe656b692d901e184be3445e084786602108599d2a51d229c0f5a48c71bf AS e2fsprogs

COPY --chmod=0755 .devcontainer/scripts/build-e2fsprogs.sh /usr/local/bin/build-e2fsprogs
RUN build-e2fsprogs /out

FROM debian:trixie-20261104-slim@sha256:a72b4433de1cf7d6bae0c4cee74d0547f58601a643b3375f070c51600d63b6b2 AS glibc

FROM scratch

COPY --from=build /out/mkfs.erofs /mkfs.erofs
COPY --from=e2fsprogs /out/e2fsck /e2fsck
COPY --from=e2fsprogs /out/resize2fs /resize2fs
COPY --from=e2fsprogs /out/tune2fs /tune2fs
COPY --from=glibc /usr/sbin/ldconfig /ldconfig
