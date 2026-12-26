#!/bin/sh
# Copyright (c) 2026 Snapflow. All rights reserved.
#
# Snapflow is licensed under the GNU Affero General Public License v3.0.
# You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
#
# SPDX-License-Identifier: AGPL-3.0

set -eu

E2FSPROGS_VERSION=1.47.4
E2FSPROGS_SHA256=da274408bebbfd13a5a2fc3cfc66e3ffff17c48534673aa67f88d49b99123b96
E2FSPROGS_URL="https://mirrors.edge.kernel.org/pub/linux/kernel/people/tytso/e2fsprogs/v${E2FSPROGS_VERSION}/e2fsprogs-${E2FSPROGS_VERSION}.tar.gz"

output_dir=${1:?output directory is required}
build_root=$(mktemp -d)
trap 'rm -rf "$build_root"' EXIT

apk add --no-cache build-base curl linux-headers

curl --proto '=https' --tlsv1.2 -fsSL --retry 5 "$E2FSPROGS_URL" -o "$build_root/e2fsprogs.tar.gz"
echo "${E2FSPROGS_SHA256}  $build_root/e2fsprogs.tar.gz" | sha256sum -c -
tar -xzf "$build_root/e2fsprogs.tar.gz" -C "$build_root"

cd "$build_root/e2fsprogs-${E2FSPROGS_VERSION}"
./configure \
  --disable-nls --disable-fuse2fs --disable-defrag --disable-debugfs --disable-imager \
  --disable-e2initrd-helper --disable-uuidd --disable-tdb --disable-backtrace \
  --enable-libuuid --enable-libblkid --without-libarchive --without-pthread \
  LDFLAGS=-static
make -j"$(nproc)" libs
make -j"$(nproc)" -C e2fsck e2fsck
make -j"$(nproc)" -C resize resize2fs
make -j"$(nproc)" -C misc tune2fs
mkdir -p "$output_dir"
for tool in e2fsck/e2fsck resize/resize2fs misc/tune2fs; do
  strip "$tool"
  install -m 0555 "$tool" "$output_dir/$(basename "$tool")"
done
"$output_dir/e2fsck" -V
