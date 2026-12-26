#!/usr/bin/env bash
# Copyright (c) 2026 Snapflow. All rights reserved.
#
# Snapflow is licensed under the GNU Affero General Public License v3.0.
# You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
#
# SPDX-License-Identifier: AGPL-3.0

set -euo pipefail

readonly usage="Usage: image.sh <build|publish>"
readonly bake_file="docker-bake.hcl"
readonly builder="snapflow"
readonly local_tag="local"
readonly release_ref="origin/main"
readonly metadata_directory="dist/images"
readonly digest_key="containerimage.digest"
readonly cache_tag="buildcache"
readonly candidate_prefix="candidate"
readonly release_prefix="build"
readonly scanned_severities="CRITICAL,HIGH"
readonly trivy_ignore_file=".trivyignore.yaml"
readonly geoip_edition_argument="GEOIP_EDITION"
readonly geoip_download="apps/api/scripts/download-geoip-database.sh"

# shellcheck source=release/scripts/settings.sh
source "release/scripts/settings.sh"

mode="${1:?${usage}}"
application="${MOON_PROJECT_ID:?Run this through moon, for example moon run api:publish}"
revision="$(git rev-parse HEAD)"

if ! docker buildx inspect "${builder}" >/dev/null 2>&1; then
	docker buildx create --name "${builder}" --driver docker-container >/dev/null
fi
export BUILDX_BUILDER="${builder}"
export_release_settings

target="$(docker buildx bake --file "${bake_file}" --print "${application}" | jq --exit-status --compact-output --arg target "${application}" '.target[$target]')"
repository="$(jq --exit-status --raw-output '.tags[0] | sub(":[^:/]+$"; "")' <<<"${target}")"
mapfile -t platforms < <(jq --exit-status --raw-output '.platforms[]' <<<"${target}")
if jq --exit-status --arg argument "${geoip_edition_argument}" '.args // {} | has($argument)' <<<"${target}" >/dev/null; then
	GEOIP_EDITION="$("${geoip_download}" --latest-edition)"
	export GEOIP_EDITION
fi

build() {
	IMAGE_TAG="${local_tag}" SNAPFLOW_SOURCE_REVISION="${revision}" \
		docker buildx bake --file "${bake_file}" --load "${application}"
	echo "Built ${repository}:${local_tag}"
}

publish() {
	if [[ -n "$(git status --porcelain --untracked-files=normal)" ]]; then
		echo "Publishing requires a clean working tree; commit the changes first" >&2
		exit 1
	fi
	if ! git merge-base --is-ancestor HEAD "${release_ref}"; then
		echo "Publishing requires a commit that is on ${release_ref}; merge it into main and fetch first" >&2
		exit 1
	fi
	local timestamp candidate release metadata digest
	timestamp="$(git show --no-patch --format=%ct HEAD)"
	candidate="${candidate_prefix}-${revision}-${timestamp}"
	release="${release_prefix}-${revision}-${timestamp}"
	metadata="${metadata_directory}/${application}.json"
	mkdir -p "${metadata_directory}"
	IMAGE_TAG="${candidate}" SNAPFLOW_SOURCE_REVISION="${revision}" \
		docker buildx bake --file "${bake_file}" --push --metadata-file "${metadata}" \
		--set "${application}.cache-to=type=registry,ref=${repository}:${cache_tag},mode=max" \
		--set "${application}.attest=type=provenance,mode=max" \
		--set "${application}.attest=type=sbom" \
		"${application}"
	digest="$(jq --exit-status --raw-output --arg target "${application}" --arg key "${digest_key}" '.[$target][$key]' "${metadata}")"
	for platform in "${platforms[@]}"; do
		trivy image --scanners vuln --severity "${scanned_severities}" --ignorefile "${trivy_ignore_file}" \
			--platform "${platform}" --exit-code 0 "${repository}@${digest}"
		trivy image --scanners vuln --severity "${scanned_severities}" --ignorefile "${trivy_ignore_file}" \
			--platform "${platform}" --ignore-unfixed --exit-code 1 --quiet "${repository}@${digest}"
	done
	docker buildx imagetools create --tag "${repository}:${release}" "${repository}@${digest}"
	jq --arg target "${application}" --arg image "${repository}:${release}" '.[$target]["image.name"] = $image' "${metadata}" >"${metadata}.next"
	mv "${metadata}.next" "${metadata}"
	echo "Published ${repository}:${release}@${digest}"
}

case "${mode}" in
build) build ;;
publish) publish ;;
*)
	echo "${usage}" >&2
	exit 1
	;;
esac
