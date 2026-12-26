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
cd /source
git config --global --add safe.directory '*'
git config --global protocol.allow never
git config --global protocol.http.allow always
git config --global protocol.https.allow always
if [ -f /run/secrets/git-credential ]; then
	git config --global "credential.$GIT_ORIGIN.helper" '!cat /run/secrets/git-credential #'
fi
if [ "$GIT_LFS" = true ]; then
	git lfs install --skip-repo
fi
if [ "$GIT_SUBMODULES" = true ]; then
	if [ -f .gitmodules ]; then
		git config --file .gitmodules --get-regexp '\.url$' \
			| sed -nE 's#^[^ ]+ (ssh://)?git@([A-Za-z0-9.-]+)[:/].*$#\2#p' \
			| sort -u \
			| while read -r host; do
				git config --global --add "url.https://$host/.insteadOf" "git@$host:"
				git config --global --add "url.https://$host/.insteadOf" "ssh://git@$host/"
			done
	fi
	git submodule update --init --recursive --depth 1 || git submodule update --init --recursive
fi
if [ "$GIT_LFS" = true ]; then
	git lfs pull
fi
find /source -name .git -prune -exec rm -rf {} +
