#!/bin/sh
# Copyright (c) 2026 Snapflow. All rights reserved.
#
# Snapflow is licensed under the GNU Affero General Public License v3.0.
# You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
#
# SPDX-License-Identifier: AGPL-3.0

set -eu

KERNEL_SOURCE_REPOSITORY=https://github.com/kernel/linux
WSL_KERNEL_SOURCE_REPOSITORY=https://github.com/microsoft/WSL2-Linux-Kernel
KERNEL_BUILD_IDENTITY=snapflow
COMMON_FRAGMENT=common.config
HYPERV_HYPERVISOR=hyperv
DXGKRNL_PATCH=dxgkrnl.patch
DXGKRNL_SOURCES="drivers/hv/dxgkrnl include/uapi/misc/d3dkmthk.h"
FORBIDDEN_OPTION=CONFIG_DEVICE_PRIVATE

fragment_dir=${1:?config fragment directory is required}
patch_dir=${2:?patch directory is required}
source_root=${3:?kernel source directory is required}
output_dir=${4:?output directory is required}
source_tag=${KERNEL_SOURCE_TAG:?kernel source tag is required}
source_commit=${KERNEL_SOURCE_COMMIT:?kernel source commit is required}
build_jobs=${KERNEL_BUILD_JOBS:-$(nproc)}
hypervisor=${KERNEL_HYPERVISOR:-}

case "${TARGETARCH:?target architecture is required}" in
  amd64)
    kernel_arch=x86_64
    kernel_target=vmlinux
    kernel_image=vmlinux
    ;;
  arm64)
    kernel_arch=arm64
    kernel_target=Image
    kernel_image=arch/arm64/boot/Image
    ;;
  *)
    echo "unsupported guest kernel architecture: ${TARGETARCH}" >&2
    exit 1
    ;;
esac

fetch_pinned() {
  remote=$1
  tag=$2
  commit=$3
  shift 3
  git fetch -q --depth 1 "$@" "$remote" "refs/tags/$tag"
  if [ "$(git rev-parse 'FETCH_HEAD^{commit}')" != "$commit" ]; then
    echo "source tag $tag does not point at the pinned commit $commit" >&2
    exit 1
  fi
}

git init -q "$source_root"
cd "$source_root"
fetch_pinned "$KERNEL_SOURCE_REPOSITORY" "$source_tag" "$source_commit"
git -c advice.detachedHead=false checkout -q "$source_commit"
if [ "$hypervisor" = "$HYPERV_HYPERVISOR" ]; then
  git remote add wsl "$WSL_KERNEL_SOURCE_REPOSITORY"
  fetch_pinned wsl "${WSL_KERNEL_SOURCE_TAG:?WSL kernel source tag is required}" \
    "${WSL_KERNEL_SOURCE_COMMIT:?WSL kernel source commit is required}" --filter=blob:none
  # shellcheck disable=SC2086
  git checkout -q "$WSL_KERNEL_SOURCE_COMMIT" -- $DXGKRNL_SOURCES
  git apply "$patch_dir/$DXGKRNL_PATCH"
fi

export ARCH="$kernel_arch"
export LOCALVERSION=
export KBUILD_BUILD_USER="$KERNEL_BUILD_IDENTITY"
export KBUILD_BUILD_HOST="$KERNEL_BUILD_IDENTITY"
KBUILD_BUILD_TIMESTAMP=$(git show -s --format=%cI HEAD)
export KBUILD_BUILD_TIMESTAMP

set -- "$fragment_dir/$COMMON_FRAGMENT"
if [ -f "$fragment_dir/$kernel_arch.config" ]; then
  set -- "$@" "$fragment_dir/$kernel_arch.config"
fi
if [ -n "$hypervisor" ]; then
  set -- "$@" "$fragment_dir/$hypervisor.config"
fi

make ch_defconfig
scripts/kconfig/merge_config.sh -m .config "$@"
make olddefconfig
missing=$(grep -hvxF -f .config "$@" || true)
if [ -n "$missing" ]; then
  printf 'guest kernel options were not applied:\n%s\n' "$missing" >&2
  exit 1
fi
if grep -q "^${FORBIDDEN_OPTION}=" .config; then
  echo "${FORBIDDEN_OPTION} breaks CUDA under Cloud Hypervisor and must stay off" >&2
  exit 1
fi

make -j"$build_jobs" "$kernel_target"
mkdir -p "$output_dir"
install -m 0444 "$kernel_image" "$output_dir/kernel"
make -s kernelrelease >"$output_dir/kernel-version"
