#!/bin/sh
# Copyright (c) 2026 Snapflow. All rights reserved.
#
# Snapflow is licensed under the GNU Affero General Public License v3.0.
# You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
#
# SPDX-License-Identifier: AGPL-3.0

set -eu

KERNEL_MODULES="nvidia nvidia-uvm"
DRIVER_LIBRARIES="
libcuda
libcudadebugger
libnvcuvid
libnvidia-cfg
libnvidia-encode
libnvidia-gpucomp
libnvidia-ml
libnvidia-nvvm
libnvidia-nvvm70
libnvidia-opencl
libnvidia-opticalflow
libnvidia-ptxjitcompiler
libnvidia-tileiras
"

RUNTIME_LIBRARIES="ld-linux-x86-64.so.2 libc.so.6 libm.so.6 libdl.so.2 libpthread.so.0 librt.so.1"

driver_package=${1:?driver package is required}
kernel_tree=${2:?compiled kernel tree is required}
output_dir=${3:?output directory is required}
driver_version=${NVIDIA_DRIVER_VERSION:?driver version is required}
build_jobs=${KERNEL_BUILD_JOBS:-$(nproc)}

driver_dir=$(mktemp -d)/driver
sh "$driver_package" --extract-only --target "$driver_dir"

make -C "$kernel_tree" -j"$build_jobs" modules_prepare
cp "$kernel_tree/vmlinux.symvers" "$kernel_tree/Module.symvers"
make -C "$driver_dir/kernel-open" -j"$build_jobs" modules \
  SYSSRC="$kernel_tree" NV_KERNEL_MODULES="$KERNEL_MODULES"

mkdir -p "$output_dir/bin" "$output_dir/firmware/nvidia" "$output_dir/lib" "$output_dir/modules" \
  "$output_dir/etc/OpenCL/vendors"
kernel_release=$(make -s -C "$kernel_tree" kernelrelease)
for module in $KERNEL_MODULES; do
  built="$driver_dir/kernel-open/$module.ko"
  case "$(modinfo -F vermagic "$built")" in
    "$kernel_release "*) ;;
    *)
      echo "$module was not built for kernel $kernel_release" >&2
      exit 1
      ;;
  esac
  install -m 0444 "$built" "$output_dir/modules/$module.ko"
done
cp -r "$driver_dir/firmware" "$output_dir/firmware/nvidia/$driver_version"

for library in $DRIVER_LIBRARIES; do
  install -m 0555 "$driver_dir/$library".so.* "$output_dir/lib/"
  awk -v name="$library.so" \
    '$3 ~ /_SYMLINK$/ && $4 == "NATIVE" && index($1, name) == 1 { print $(NF - 1), $1 }' "$driver_dir/.manifest" |
    while read -r target link; do
      ln -s "$target" "$output_dir/lib/$link"
    done
done
ldconfig -n "$output_dir/lib"
dangling=$(find "$output_dir/lib" -xtype l)
if [ -n "$dangling" ]; then
  printf 'driver library links point at missing files:\n%s\n' "$dangling" >&2
  exit 1
fi

mkdir -p "$output_dir/runtime"
for library in $RUNTIME_LIBRARIES; do
  install -m 0555 "/lib/x86_64-linux-gnu/$library" "$output_dir/runtime/"
done
install -m 0444 /usr/share/doc/libc6/copyright "$output_dir/runtime/LICENSE"

install -m 0555 "$driver_dir/nvidia-smi" "$output_dir/bin/"
install -m 0444 "$driver_dir/nvidia.icd" "$output_dir/etc/OpenCL/vendors/"
install -m 0444 "$driver_dir/LICENSE" "$output_dir/LICENSE"
printf '%s\n' "$driver_version" >"$output_dir/driver-version"
