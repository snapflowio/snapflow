#!/usr/bin/env bash
# Copyright (c) 2026 Snapflow. All rights reserved.
#
# Snapflow is licensed under the GNU Affero General Public License v3.0.
# You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
#
# SPDX-License-Identifier: AGPL-3.0

set -euo pipefail

readonly image_group="applications"
readonly filters=".github/filters/images.yml"

joined_lines() {
	sed -e ':join' -e '/\\$/{N;s/\\\n/ /;b join' -e '}' "$1"
}

copied_files() {
	local -a sources
	mapfile -t sources < <(joined_lines "$1" | awk '
		$1 == "COPY" && !/--from=/ { for (i = 2; i < NF; i++) if ($i !~ /^--/) print $i }
	')
	git ls-files -- "$1" "${sources[@]}" | sort -u
}

watched_files() {
	local -a patterns
	mapfile -t patterns < <(APP="$1" yq --exit-status 'explode(.) | .[strenv(APP)] | flatten | .[] | ":(glob)" + .' "${filters}")
	git ls-files -- "${patterns[@]}" | sort -u
}

unset_arguments() {
	joined_lines "$1" | awk '$1 == "ARG" { for (i = 2; i <= NF; i++) if ($i !~ /=./) { sub(/=$/, "", $i); print $i } }' | sort -u
}

targets="$(docker buildx bake --progress quiet --print "${image_group}")"
failed=0
while read -r application dockerfile; do
	unwatched="$(comm -23 <(copied_files "${dockerfile}") <(watched_files "${application}"))"
	if [[ -n "${unwatched}" ]]; then
		printf 'error: %s copies files that the %s patterns of %s do not match, so changing them would not rebuild it:\n%s\n' \
			"${dockerfile}" "${application}" "${filters}" "${unwatched}" >&2
		failed=1
	fi
	unpassed="$(comm -23 <(unset_arguments "${dockerfile}") \
		<(jq --raw-output --arg target "${application}" '.target[$target].args // {} | keys[]' <<<"${targets}" | sort -u))"
	if [[ -n "${unpassed}" ]]; then
		printf 'error: docker-bake.hcl does not pass build arguments that %s leaves unset:\n%s\n' "${dockerfile}" "${unpassed}" >&2
		failed=1
	fi
done < <(jq --exit-status --raw-output --arg group "${image_group}" \
	'.target as $targets | .group[$group].targets[] | "\(.) \($targets[.].dockerfile)"' <<<"${targets}")
exit "${failed}"
