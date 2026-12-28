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

# shellcheck shell=sh
set -eu
user="$1"
output="$2"
run_image="$3"
app_image="$4"
mkdir -p /workspace /layers
cp -a /source/. /workspace/
chown -R "$user:$user" /workspace /layers /cache "$output"
export CNB_PLATFORM_API=0.14 CNB_EXPERIMENTAL_MODE=quiet CNB_NO_COLOR=true
exec /cnb/lifecycle/creator \
	-app /workspace -layers /layers -platform /platform -cache-dir /cache \
	-uid "$user" -gid "$user" \
	-layout -layout-dir /layout -run-image "$run_image" "$app_image"
