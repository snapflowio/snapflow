#!/usr/bin/env bash
# Copyright (c) 2026 Snapflow. All rights reserved.
#
# Snapflow is licensed under the GNU Affero General Public License v3.0.
# You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
#
# SPDX-License-Identifier: AGPL-3.0

set -euo pipefail

readonly bake_file="docker-bake.hcl"
readonly image_apps=".github/filters/images.yml"
readonly resolved_by_image_build="GEOIP_EDITION"
readonly image_group="applications"
readonly alert_email="release/package/alert-email.tmpl"
readonly alert_email_templates=(snapflow.alert.subject snapflow.alert.html snapflow.alert.text)

# shellcheck source=release/scripts/settings.sh
source "release/scripts/settings.sh"

copy_sources() {
	awk '
		/\\$/ { sub(/\\$/, ""); joined = joined $0 " "; next }
		{ print joined $0; joined = "" }
	' "$1" | awk '
		toupper($1) == "COPY" || toupper($1) == "ADD" {
			staged = 0; count = 0
			for (i = 2; i <= NF; i++) {
				if ($i ~ /^--from=/) staged = 1
				else if ($i !~ /^--/) words[++count] = $i
			}
			if (!staged) for (i = 1; i < count; i++) print words[i]
		}
	'
}

local_go_replacements() {
	local module="$1"
	local -a targets
	mapfile -t targets < <(sed -nE 's#^(replace[[:space:]]+)?[[:space:]]*[^[:space:]]+([[:space:]]+[^[:space:]]+)?[[:space:]]+=>[[:space:]]+(\.[^[:space:]]*)[[:space:]]*$#\3#p' "${module}/go.mod")
	if ((${#targets[@]})); then
		realpath --relative-to=. "${targets[@]/#/${module}/}"
	fi
}

workspace_packages() {
	local app name
	for app in "$@"; do
		if [[ -f "${app}/package.json" ]]; then
			name="$(jq --exit-status --raw-output .name "${app}/package.json")" || return
			pnpm --silent --filter "${name}..." list --depth -1 --json |
				jq --exit-status --raw-output --arg root "${PWD}/" '.[].path | ltrimstr($root) | ., . + "/package.json"' || return
		fi
		if [[ -f "${app}/go.mod" ]]; then
			local_go_replacements "${app}" || return
		fi
	done
}

missing_workspace_packages() {
	local dockerfile="$1" sources required
	local -a apps
	sources="$(copy_sources "${dockerfile}" | sed -E 's#^\./##; s#/+$##' | sort -u)" || return
	mapfile -t apps < <(grep --only-matching --extended-regexp '^apps/[^/]+' <<<"${sources}" | sort -u)
	required="$(workspace_packages "${apps[@]}")" || return
	comm -23 <(sort -u <<<"${required}") <(cat <<<"${sources}")
}

unset_build_arguments() {
	awk '
		toupper($1) == "ARG" {
			for (i = 2; i <= NF; i++) if ($i !~ /=./) { sub(/=$/, "", $i); print $i }
		}
	' "$1" | sort -u
}

missing_build_arguments() {
	local app="$1" dockerfile="$2" passed
	passed="$(jq --raw-output --arg target "${app}" '.target[$target].args // {} | keys[]' <<<"${bake}")" || return
	comm -23 <(unset_build_arguments "${dockerfile}") <(sort -u <<<"${passed}")
}

uncovered_image_files() {
	local app="$1" dockerfile="$2" listed patterns sources
	listed="$(APP="${app}" yq --exit-status '.[strenv(APP)][] | ":(glob)" + .' "${image_apps}")" || {
		echo "error: ${image_apps} has no patterns for ${app}" >&2
		return 1
	}
	mapfile -t patterns <<<"${listed}"
	mapfile -t sources < <(copy_sources "${dockerfile}")
	comm -23 <(git ls-files -- "${dockerfile}" "${sources[@]}" | sort -u) <(git ls-files -- "${patterns[@]}" | sort -u)
}

missing_release_settings() {
	comm -23 \
		<(sed -nE 's/^variable "([A-Z0-9_]+)" \{\}$/\1/p' "${bake_file}" | grep --line-regexp --invert-match "${resolved_by_image_build}" | sort -u) \
		<(grep --only-matching --extended-regexp '^[A-Z0-9_]+' "${release_settings}" | sort -u)
}

check_alert_email() {
	local name
	for name in "${alert_email_templates[@]}"; do
		amtool template render --template.glob "${alert_email}" --template.text "{{ template \"${name}\" . }}" >/dev/null || {
			echo "error: ${alert_email} does not render ${name}" >&2
			return 1
		}
	done
}

echo "Validating the settings every image build reads"
missing="$(missing_release_settings)"
if [[ -n "${missing}" ]]; then
	printf 'error: %s needs settings that %s does not name:\n%s\n' "${bake_file}" "${release_settings}" "${missing}" >&2
	exit 1
fi
export_release_settings

echo "Validating the alert email template"
check_alert_email

echo "Validating that every image copies the workspace packages its apps depend on, gets every build argument its Dockerfile leaves unset and that ${image_apps} covers every file it copies"
bake="$(docker buildx bake --progress quiet --print "${image_group}")"
images="$(jq --exit-status --raw-output --arg group "${image_group}" '.target as $targets | .group[$group].targets[] | "\(.) \($targets[.].dockerfile)"' <<<"${bake}")"
invalid_images=0
while read -r app dockerfile; do
	missing="$(missing_workspace_packages "${dockerfile}")"
	if [[ -n "${missing}" ]]; then
		printf 'error: %s does not copy workspace packages its apps depend on, so the %s image would not build:\n%s\n' "${dockerfile}" "${app}" "${missing}" >&2
		invalid_images=1
	fi
	unpassed="$(missing_build_arguments "${app}" "${dockerfile}")"
	if [[ -n "${unpassed}" ]]; then
		printf 'error: %s declares build arguments without a value that the %s target of docker-bake.hcl does not pass, so the image would be built without them:\n%s\n' "${dockerfile}" "${app}" "${unpassed}" >&2
		invalid_images=1
	fi
	uncovered="$(uncovered_image_files "${app}" "${dockerfile}")"
	if [[ -n "${uncovered}" ]]; then
		printf 'error: %s copies files that its %s patterns do not cover, so changing them would not rebuild it:\n%s\n' "${app}" "${image_apps}" "${uncovered}" >&2
		invalid_images=1
	fi
done <<<"${images}"
if ((invalid_images)); then
	exit 1
fi
