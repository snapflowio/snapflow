#!/usr/bin/env bash
# Copyright (c) 2026 Snapflow. All rights reserved.
#
# Snapflow is licensed under the GNU Affero General Public License v3.0.
# You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
#
# SPDX-License-Identifier: AGPL-3.0

set -euo pipefail

readonly registry="ghcr.io"
readonly namespace="snapflowio/snapflow"
readonly chart="deploy/charts/snapflow"
readonly chart_repository="oci://${registry}/${namespace}/charts"
readonly release_repository="oci://${registry}/${namespace}/deploy"
readonly release_channel="latest"
readonly apps_root="deploy/apps/production"
readonly deployed_apps="deploy/clusters/production/apps/kustomization.yaml"
readonly release_pins="deploy/clusters/production/release.env"
readonly release_paths=(deploy/apps deploy/clusters deploy/components deploy/infrastructure deploy/monitoring deploy/platform)
readonly build_tag_pattern='^build-[0-9a-f]{40}-[0-9]+$'
readonly build_candidates=20
readonly provenance_predicate="https://slsa.dev/provenance/v1"
readonly image_signer="https://github.com/snapflowio/snapflow/.github/workflows/images.yml@refs/heads/main"

revision="$(git rev-parse HEAD)"

image_variables() {
	grep --recursive --only-matching --no-filename --extended-regexp '\$\{[A-Z_]+_IMAGE_TAG\}' "${apps_root}" |
		sed -E 's/^\$\{([A-Z_]+)_IMAGE_TAG\}$/\1/' | sort --unique
}

app_name() {
	tr '[:upper:]_' '[:lower:]-' <<<"$1"
}

registry_token() {
	curl --fail --silent --show-error "https://${registry}/token?scope=repository:${namespace}/$1:pull" | jq --exit-status --raw-output .token
}

build_tags() {
	local app="$1" token url tags=() page
	token="$(registry_token "${app}")"
	url="https://${registry}/v2/${namespace}/${app}/tags/list?n=1000"
	while [[ -n "${url}" ]]; do
		page="$(curl --fail --silent --show-error --dump-header "${headers}" --header "Authorization: Bearer ${token}" "${url}")" || return 1
		mapfile -t -O "${#tags[@]}" tags < <(jq --raw-output '.tags // [] | .[]' <<<"${page}")
		url="$(sed -nE 's/^[Ll]ink: <([^>]+)>; rel="next".*/\1/p' "${headers}" | tr -d '\r')"
		[[ -n "${url}" ]] && url="https://${registry}${url}"
	done
	printf '%s\n' "${tags[@]}" | grep --extended-regexp "${build_tag_pattern}" | sort --field-separator=- --key=3,3nr | head -n "${build_candidates}"
}

image_digest() {
	docker buildx imagetools inspect "${registry}/${namespace}/$1:$2" --format '{{json .Manifest}}' | jq --exit-status --raw-output .digest
}

attested() {
	gh attestation verify "oci://${registry}/${namespace}/$1@$2" --bundle-from-oci --owner "${namespace%%/*}" \
		--cert-identity "${image_signer}" --predicate-type "${provenance_predicate}" >/dev/null 2>&1
}

deployable_build() {
	local app="$1" tag digest
	while read -r tag; do
		[[ -n "${tag}" ]] || continue
		digest="$(image_digest "${app}" "${tag}")"
		if attested "${app}" "${digest}"; then
			printf '%s %s\n' "${tag}" "${digest}"
			return 0
		fi
		echo "Skipping ${app}:${tag}, which has no provenance attestation from ${image_signer}" >&2
	done < <(build_tags "${app}")
	return 1
}

write_pins() {
	local chart_digest="$1" variable app tag digest build
	{
		printf 'SNAPFLOW_CHART_DIGEST=%s\n' "${chart_digest}"
		for variable in $(image_variables); do
			app="$(app_name "${variable}")"
			tag="" digest=""
			if build="$(deployable_build "${app}")"; then
				read -r tag digest <<<"${build}"
			elif grep --quiet --line-regexp "  - ${app}.yaml" "${deployed_apps}"; then
				echo "error: ${app} is deployed but ${registry}/${namespace}/${app} has no attested build" >&2
				return 1
			fi
			printf '%s_IMAGE_TAG=%s\n%s_IMAGE_DIGEST=%s\n' "${variable}" "${tag}" "${variable}" "${digest}"
		done
	} >"$2"
}

publish_chart() {
	local version output digest
	version="$(yq --exit-status .version "${chart}/Chart.yaml")-g${revision}"
	helm package "${chart}" --version "${version}" --destination "${work}" >/dev/null
	output="$(helm push "${work}/snapflow-${version}.tgz" "${chart_repository}" 2>&1)"
	digest="$(sed -nE 's/^Digest: (sha256:[0-9a-f]{64})$/\1/p' <<<"${output}")"
	[[ -n "${digest}" ]]
	cosign sign --yes "${registry}/${namespace}/charts/snapflow@${digest}" >/dev/null
	printf '%s\n' "${digest}"
}

publish_release() {
	local staging="${work}/release" digest
	mkdir -p "${staging}"
	git archive HEAD "${release_paths[@]}" | tar --extract --directory "${staging}"
	cp "${release_pins}" "${staging}/${release_pins}"
	digest="$(flux push artifact "${release_repository}:${revision}" --path "${staging}" --source "$(git config --get remote.origin.url)" \
		--revision "main@sha1:${revision}" --reproducible --output json | jq --exit-status --raw-output .digest)"
	cosign sign --yes "${release_repository#oci://}@${digest}" >/dev/null
	flux tag artifact "${release_repository}:${revision}" --tag "${release_channel}"
	printf '%s\n' "${digest}"
}

work="$(mktemp -d)"
headers="${work}/headers"
trap 'rm -rf "${work}"' EXIT

chart_digest="$(publish_chart)"
write_pins "${chart_digest}" "${release_pins}"
release_digest="$(publish_release)"
echo "Published ${release_repository}:${revision}@${release_digest} as ${release_channel}"
cat "${release_pins}"
