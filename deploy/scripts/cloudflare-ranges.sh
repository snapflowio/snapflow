#!/usr/bin/env bash
# Copyright (c) 2026 Snapflow. All rights reserved.
#
# Snapflow is licensed under the GNU Affero General Public License v3.0.
# You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
#
# SPDX-License-Identifier: AGPL-3.0

set -euo pipefail

readonly traefik="deploy/infrastructure/controllers/traefik.yaml"
readonly published_url="https://api.cloudflare.com/client/v4/ips"

usage() {
	echo "usage: $0 --check | --published" >&2
	exit 2
}

trusted_ranges() {
	yq 'select(.kind == "HelmChartConfig") | .spec.valuesContent' "${traefik}" |
		yq '.ports.cloudflare.forwardedHeaders.trustedIPs[]' | sort
}

origin_trusted_ranges() {
	yq 'select(.kind == "HelmChartConfig") | .spec.valuesContent' "${traefik}" |
		yq '.ports.origin.forwardedHeaders.trustedIPs[]' | sort
}

allowed_ranges() {
	yq 'select(.kind == "Middleware" and .metadata.name == "cloudflare-only") | .spec.ipAllowList.sourceRange[]' "${traefik}" | sort
}

published_ranges() {
	local response
	response="$(curl --silent --show-error --fail --retry 3 "${published_url}")"
	jq --exit-status '.success and (.result.ipv4_cidrs | length > 0) and (.result.ipv6_cidrs | length > 0)' <<<"${response}" >/dev/null
	jq --raw-output '.result.ipv4_cidrs[], .result.ipv6_cidrs[]' <<<"${response}" | sort
}

compare() {
	local name="$1" expected="$2" actual="$3" difference
	if ! difference="$(diff <(printf '%s\n' "${expected}") <(printf '%s\n' "${actual}"))"; then
		printf 'error: %s differ from the ipAllowList of the cloudflare-only Middleware in %s:\n%s\n' "${name}" "${traefik}" "${difference}" >&2
		return 1
	fi
}

[[ $# -eq 1 ]] || usage
allowed="$(allowed_ranges)"
[[ -n "${allowed}" ]] || {
	echo "error: ${traefik} has no cloudflare-only ipAllowList" >&2
	exit 1
}
status=0
compare "the cloudflare entrypoint's trusted forwarding ranges" "${allowed}" "$(trusted_ranges)" || status=1
compare "the origin entrypoint's trusted forwarding ranges" "${allowed}" "$(origin_trusted_ranges)" || status=1
case "$1" in
--check) ;;
--published)
	compare "Cloudflare's published IP ranges (${published_url})" "${allowed}" "$(published_ranges)" || status=1
	;;
*) usage ;;
esac
exit "${status}"
