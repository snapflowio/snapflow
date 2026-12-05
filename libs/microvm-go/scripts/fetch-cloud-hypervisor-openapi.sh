#!/usr/bin/env sh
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

set -eu

if [ "$#" -ne 1 ]; then
	echo "usage: $0 <output.yaml>" >&2
	exit 2
fi

output=$1
version=v55.0
digest=a5eda880080cd32f0eed4b514ccd6961805528b1bc4a088794676890a4126daa
source_url=https://raw.githubusercontent.com/cloud-hypervisor/cloud-hypervisor/$version/vmm/src/api/openapi/cloud-hypervisor.yaml

mkdir -p "$(dirname "$output")"
partial="$output.partial"
trap 'rm -f "$partial"' EXIT

curl --fail --silent --show-error --location --proto '=https' --output "$partial" "$source_url"
echo "$digest  $partial" | sha256sum --check --quiet
mv "$partial" "$output"
echo "Cloud Hypervisor $version OpenAPI saved to $output"
