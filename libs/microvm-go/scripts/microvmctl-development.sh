#!/usr/bin/env bash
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

set -euo pipefail

readonly binary=../../dist/libs/microvm-go/microvmctl
readonly data_dir=../../.tmp/microvm-dev
readonly forwarded_environment=MICROVMCTL_ISOLATION,MICROVMCTL_HYPERVISOR,MICROVMCTL_HYPERVISOR_VERSION,MICROVMCTL_KERNEL,MICROVMCTL_INITRD,MICROVMCTL_GUEST_REGISTRY_URL,MICROVMCTL_GUEST_BUNDLES,MICROVMCTL_IMAGE

if (($# == 0)); then
	printf 'usage: moon run microvm-go:microvmctl -- <doctor|smoke> [flags]\n' >&2
	exit 2
fi

command_name="$1"
shift
exec sudo --preserve-env="$forwarded_environment" "$binary" "$command_name" --data-dir "$data_dir" "$@"
