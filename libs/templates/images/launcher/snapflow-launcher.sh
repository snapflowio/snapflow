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

SF_LAUNCHER_NAME=snapflow-launcher
SF_RUNTIME_DIRECTORY=/tmp/snapflow-launcher
SF_CONSOLE_FIFO=$SF_RUNTIME_DIRECTORY/console
SF_CONSOLE_WRITE_TIMEOUT_SECONDS=5
SF_DOWNLOAD_RETRIES=5
SF_DOWNLOAD_CONNECT_TIMEOUT_SECONDS=30
SF_INSTALL_MARKER=.snapflow-installed
SF_INSTALL_STAGING_PREFIX=.snapflow-install.
SF_USAGE_EXIT_CODE=2
SF_NEWLINE='
'
SF_CARRIAGE_RETURN=$(printf '\r')

sf_log() {
	printf '[%s] %s\n' "$SF_LAUNCHER_NAME" "$*" >&2
}

sf_fail() {
	sf_log "$*"
	exit 1
}

sf_usage() {
	printf 'usage: %s\n' "$1" >&2
	exit "$SF_USAGE_EXIT_CODE"
}

sf_require_single_line() {
	case "$2" in
	*"$SF_NEWLINE"* | *"$SF_CARRIAGE_RETURN"*) sf_fail "$1 must be a single line" ;;
	esac
}
