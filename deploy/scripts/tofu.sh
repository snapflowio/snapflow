#!/usr/bin/env bash
# Copyright (c) 2026 Snapflow. All rights reserved.
#
# Snapflow is licensed under the GNU Affero General Public License v3.0.
# You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
#
# SPDX-License-Identifier: AGPL-3.0

set -euo pipefail

readonly openbao_address="http://127.0.0.1:8200"
readonly openbao_namespace="openbao"
readonly openbao_workload="statefulset/openbao"
readonly openbao_container="openbao"
readonly operator_role="snapflow-operator"
readonly operator_account="snapflow-openbao-operator"
readonly operator_audience="openbao"
readonly operator_jwt_duration="10m"
readonly kv_mount="secret"
readonly deploy_secret="snapflow/deploy"
readonly backups_secret_prefix="snapflow/backups"
readonly state_secret="${backups_secret_prefix}/tofu"
readonly backup_credentials_output="backup_credentials"

openbao_token=""

usage() {
	echo "usage: $0 <cloudflare|github|cluster> [plan|apply] [tofu arguments]" >&2
	exit 2
}

fail() {
	printf 'error: %s\n' "$1" >&2
	exit 1
}

openbao_exec() {
	kubectl --namespace "${openbao_namespace}" exec --stdin "${openbao_workload}" --container "${openbao_container}" -- "$@"
}

openbao_login() {
	[[ -z "${openbao_token}" ]] || return 0
	local jwt
	jwt="$(kubectl --namespace "${openbao_namespace}" create token "${operator_account}" \
		--audience "${operator_audience}" --duration "${operator_jwt_duration}")" ||
		fail "cannot sign in to OpenBao through the cluster in KUBECONFIG; export the credentials instead"
	# shellcheck disable=SC2016
	openbao_token="$(printf '%s\n' "${jwt}" | openbao_exec sh -c \
		'read -r jwt && exec bao write -address="$1" -field=token auth/kubernetes/login role="$2" jwt="${jwt}"' \
		sh "${openbao_address}" "${operator_role}")" ||
		fail "OpenBao refused the ${operator_role} login"
}

openbao_field() {
	# shellcheck disable=SC2016
	printf '%s\n' "${openbao_token}" | openbao_exec sh -c \
		'read -r BAO_TOKEN && export BAO_TOKEN && exec bao kv get -address="$1" -mount="$2" -field="$3" "$4"' \
		sh "${openbao_address}" "${kv_mount}" "$2" "$1"
}

from_openbao() {
	local variable="$1" path="$2" field="$3" value
	[[ -z "${!variable:-}" ]] || return 0
	openbao_login
	if ! value="$(openbao_field "${path}" "${field}")" || [[ -z "${value}" ]]; then
		fail "OpenBao has no ${field} at ${kv_mount}/${path}; store it there or export ${variable}"
	fi
	export "${variable}=${value}"
}

openbao_put_json() {
	# shellcheck disable=SC2016
	printf '%s\n%s\n' "${openbao_token}" "$2" | openbao_exec sh -c \
		'read -r BAO_TOKEN && export BAO_TOKEN && exec bao kv put -address="$1" -mount="$2" "$3" - >/dev/null' \
		sh "${openbao_address}" "${kv_mount}" "$1"
}

publish_backup_credentials() {
	local credentials workload
	credentials="$(tofu -chdir="${directory}" output -json "${backup_credentials_output}")" ||
		fail "cannot read the ${backup_credentials_output} output"
	openbao_login
	for workload in $(yq --input-format json '. | keys | .[]' <<<"${credentials}"); do
		openbao_put_json "${backups_secret_prefix}/${workload}" \
			"$(yq --input-format json --output-format json --indent 0 ".[\"${workload}\"]" <<<"${credentials}")" ||
			fail "cannot store the ${workload} backup credentials at ${kv_mount}/${backups_secret_prefix}/${workload}"
		echo "Stored the ${workload} backup credentials at ${kv_mount}/${backups_secret_prefix}/${workload}"
	done
}

github_token() {
	[[ -z "${GITHUB_TOKEN:-}" ]] || return 0
	GITHUB_TOKEN="$(gh auth token)" || fail "no GitHub token; run gh auth login or export GITHUB_TOKEN"
	export GITHUB_TOKEN
}

[[ $# -ge 1 ]] || usage
root="$1"
shift
action="apply"
if [[ $# -ge 1 && ("$1" == "plan" || "$1" == "apply") ]]; then
	action="$1"
	shift
fi

case "${root}" in
cloudflare | github | cluster) ;;
*) usage ;;
esac

from_openbao AWS_ACCESS_KEY_ID "${state_secret}" access-key-id
from_openbao AWS_SECRET_ACCESS_KEY "${state_secret}" secret-access-key
from_openbao TF_VAR_state_passphrase "${deploy_secret}" tofu-state-passphrase
case "${root}" in
cloudflare) from_openbao CLOUDFLARE_API_TOKEN "${deploy_secret}" cloudflare-api-token ;;
github) github_token ;;
cluster) ;;
esac

directory="$(dirname "${BASH_SOURCE[0]}")/../tofu/${root}"
tofu -chdir="${directory}" init -input=false
tofu -chdir="${directory}" "${action}" "$@"
if [[ "${root}" == cloudflare && "${action}" == apply ]]; then
	publish_backup_credentials
fi
