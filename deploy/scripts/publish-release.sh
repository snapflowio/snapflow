#!/usr/bin/env bash
# Copyright (c) 2026 Snapflow. All rights reserved.
#
# Snapflow is licensed under the GNU Affero General Public License v3.0.
# You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
#
# SPDX-License-Identifier: AGPL-3.0

set -euo pipefail
shopt -s inherit_errexit

readonly registry="ghcr.io"
readonly namespace="snapflowio/snapflow"
readonly chart="deploy/charts/snapflow"
readonly chart_repository="oci://${registry}/${namespace}/charts"
readonly release_name="deploy"
readonly release_repository="oci://${registry}/${namespace}/${release_name}"
readonly release_channel="latest"
readonly release_manifest_type="application/vnd.oci.image.manifest.v1+json"
readonly revision_annotation="org.opencontainers.image.revision"
readonly http_ok=200
readonly http_not_found=404
readonly image_apps=".github/filters/images.yml"
readonly chart_stage="deploy/clusters/production/apps/chart.yaml"
readonly deployed_apps="deploy/clusters/production/apps/kustomization.yaml"
readonly api_pinned_images=(sandbox)
readonly release_paths=(deploy/apps deploy/clusters deploy/components deploy/infrastructure deploy/monitoring deploy/platform)
readonly build_tag_pattern='^build-[0-9a-f]{40}-[0-9]+$'
readonly build_candidates=20
readonly provenance_predicate="https://slsa.dev/provenance/v1"
readonly image_signer="https://github.com/snapflowio/snapflow/.github/workflows/images.yml@refs/heads/main"

revision="$(git rev-parse HEAD)"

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
	{
		gh attestation verify "oci://${registry}/${namespace}/$1@$2" --bundle-from-oci --owner "${namespace%%/*}" \
			--cert-identity "${image_signer}" --predicate-type "${provenance_predicate}" >/dev/null
	} 2>&1
}

deployable_build() {
	local app="$1" tag digest rejection
	while read -r tag; do
		[[ -n "${tag}" ]] || continue
		digest="$(image_digest "${app}" "${tag}")"
		if rejection="$(attested "${app}" "${digest}")"; then
			printf '%s %s\n' "${tag}" "${digest}"
			return 0
		fi
		echo "Skipping ${app}:${tag}, whose provenance attestation from ${image_signer} did not verify: ${rejection}" >&2
	done < <(build_tags "${app}")
	return 1
}

deployed() {
	grep --quiet --line-regexp "  - $1.yaml" "${deployed_apps}"
}

required() {
	local image
	deployed "$1" && return 0
	for image in "${api_pinned_images[@]}"; do
		[[ "${image}" == "$1" ]] && return 0
	done
	return 1
}

current_build() {
	local app="$1" tag="$2" build_revision patterns app_paths status=0
	build_revision="${tag#build-}"
	build_revision="${build_revision%-*}"
	patterns="$(APP="${app}" yq --exit-status '.[strenv(APP)][] | ":(glob)" + .' "${image_apps}")" || return 1
	mapfile -t app_paths <<<"${patterns}"
	git diff --quiet "${build_revision}" "${revision}" -- "${app_paths[@]}" || status=$?
	case "${status}" in
	0) return 0 ;;
	1) echo "error: ${app} changed after ${tag}; publish its image (Publish images, application=${app}) first" >&2 ;;
	*) echo "error: cannot compare ${app}:${tag} with ${revision}; ${build_revision} is not in this checkout" >&2 ;;
	esac
	return 1
}

pin_images() {
	local values="$1" app build tag digest
	while read -r app; do
		if build="$(deployable_build "${app}")"; then
			read -r tag digest <<<"${build}"
			if required "${app}" && ! current_build "${app}" "${tag}"; then
				return 1
			fi
			APP="${app}" TAG="${tag}" DIGEST="${digest}" \
				yq --inplace '.images[strenv(APP)] = {"tag": strenv(TAG), "digest": strenv(DIGEST)}' "${values}"
			printf '%s %s@%s\n' "${app}" "${tag}" "${digest}"
		elif required "${app}"; then
			echo "error: ${app} is required by the release but ${registry}/${namespace}/${app} has no attested build" >&2
			return 1
		fi
	done < <(yq --exit-status 'keys | .[]' "${image_apps}")
}

publish_chart() {
	local staged="${work}/chart" version output digest
	cp -r "${chart}" "${staged}"
	pin_images "${staged}/values.yaml" >&2
	version="$(yq --exit-status .version "${staged}/Chart.yaml")-g${revision}"
	helm package "${staged}" --version "${version}" --destination "${work}" >/dev/null
	output="$(helm push "${work}/snapflow-${version}.tgz" "${chart_repository}" 2>&1)"
	digest="$(sed -nE 's/^Digest: (sha256:[0-9a-f]{64})$/\1/p' <<<"${output}")"
	[[ -n "${digest}" ]]
	cosign sign --yes "${registry}/${namespace}/charts/snapflow@${digest}" >/dev/null
	printf '%s\n' "${digest}"
}

released_revision() {
	local token manifest="${work}/released.json" status
	token="$(registry_token "${release_name}")"
	status="$(curl --silent --show-error --output "${manifest}" --write-out '%{http_code}' --header "Authorization: Bearer ${token}" \
		--header "Accept: ${release_manifest_type}" "https://${registry}/v2/${namespace}/${release_name}/manifests/${release_channel}")"
	case "${status}" in
	"${http_ok}")
		ANNOTATION="${revision_annotation}" jq --exit-status --raw-output '.annotations[env.ANNOTATION] | sub("^.*@sha1:"; "")' "${manifest}"
		;;
	"${http_not_found}") ;;
	*)
		echo "error: cannot read ${release_repository}:${release_channel}, the registry answered HTTP ${status}" >&2
		return 1
		;;
	esac
}

publish_release() {
	local chart_digest="$1" staging="${work}/release" digest released
	mkdir -p "${staging}"
	git archive HEAD "${release_paths[@]}" | tar --extract --directory "${staging}"
	DIGEST="${chart_digest}" yq --inplace '.spec.postBuild.substitute.SNAPFLOW_CHART_DIGEST = strenv(DIGEST)' "${staging}/${chart_stage}"
	digest="$(flux push artifact "${release_repository}:${revision}" --path "${staging}" --source "$(git config --get remote.origin.url)" \
		--revision "main@sha1:${revision}" --reproducible --output json | jq --exit-status --raw-output .digest)"
	cosign sign --yes "${release_repository#oci://}@${digest}" >/dev/null
	released="$(released_revision)"
	if [[ -n "${released}" ]]; then
		if ! git cat-file -e "${released}^{commit}"; then
			echo "error: ${release_channel} points at ${released}, which is not a commit on main; run Roll back with a main commit first" >&2
			return 1
		fi
		if ! git merge-base --is-ancestor "${released}" "${revision}"; then
			echo "Published ${release_repository}:${revision}@${digest} but left ${release_channel} on ${released}, which is newer; run Roll back with ${revision} to deploy it"
			return 0
		fi
	fi
	flux tag artifact "${release_repository}:${revision}" --tag "${release_channel}"
	echo "Published ${release_repository}:${revision}@${digest} as ${release_channel}"
}

work="$(mktemp -d)"
headers="${work}/headers"
trap 'rm -rf "${work}"' EXIT

chart_digest="$(publish_chart)"
echo "Published chart ${chart_repository}/snapflow@${chart_digest}"
publish_release "${chart_digest}"
