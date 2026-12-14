#!/bin/sh
set -eu

KERNEL_SOURCE_REPOSITORY=https://github.com/kernel/linux
KERNEL_BUILD_IDENTITY=snapflow
COMMON_FRAGMENT=common.config

fragment_dir=${1:?config fragment directory is required}
output_dir=${2:?output directory is required}
source_tag=${KERNEL_SOURCE_TAG:?kernel source tag is required}
source_commit=${KERNEL_SOURCE_COMMIT:?kernel source commit is required}
build_jobs=${KERNEL_BUILD_JOBS:-$(nproc)}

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

source_root=$(mktemp -d)
trap 'rm -rf "$source_root"' EXIT

git -C "$source_root" init -q
git -C "$source_root" fetch -q --depth 1 "$KERNEL_SOURCE_REPOSITORY" "refs/tags/${source_tag}"
git -C "$source_root" -c advice.detachedHead=false checkout -q FETCH_HEAD
if [ "$(git -C "$source_root" rev-parse HEAD)" != "$source_commit" ]; then
  echo "kernel source tag ${source_tag} does not point at the pinned commit ${source_commit}" >&2
  exit 1
fi

cd "$source_root"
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

make ch_defconfig
scripts/kconfig/merge_config.sh -m .config "$@"
make olddefconfig
missing=$(grep -hvxF -f .config "$@" || true)
if [ -n "$missing" ]; then
  printf 'guest kernel options were not applied:\n%s\n' "$missing" >&2
  exit 1
fi

make -j"$build_jobs" "$kernel_target"
mkdir -p "$output_dir"
install -m 0444 "$kernel_image" "$output_dir/kernel"
make -s kernelrelease >"$output_dir/kernel-version"
