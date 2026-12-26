#!/bin/sh
# Copyright (c) 2026 Snapflow. All rights reserved.
#
# Snapflow is licensed under the GNU Affero General Public License v3.0.
# You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
#
# SPDX-License-Identifier: AGPL-3.0

set -eu

# shellcheck source=release/package/openbao/shared.sh
. "$(dirname "$0")/shared.sh"

readonly init_file="/openbao/init/init.json"
readonly tunnel_root_common_name="Snapflow Local Tunnel Root CA"
readonly tunnel_root_issuer="snapflow-local-tunnel-root"
readonly origin_pull_root_common_name="Snapflow Local Cloudflare Origin Pull Root CA"
readonly origin_pull_root_issuer="snapflow-local-origin-pull-root"
readonly keyring_key_id="development-1"
readonly approle_mount="approle"
readonly api_credentials_dir="/run/snapflow-openbao"
readonly api_token_ttl="1h"
readonly api_token_max_ttl="24h"
readonly edge_credentials_dir="/export/edge-approle"
readonly edge_token_ttl="10m"
readonly ca_path="/export/tunnel-client-ca.pem"
readonly unseal_shares=1
readonly startup_attempts=30
readonly edge_pki_mount="pki-local-edge"
readonly edge_policy="snapflow-local-edge"
readonly edge_key_type="ec"
readonly edge_key_bits=256
readonly edge_root_ttl="87600h"
readonly edge_leaf_ttl="2160h"
readonly edge_server_root="local-edge-root"
readonly edge_server_root_common_name="Snapflow Local Development Root"
readonly edge_server_permitted_domains="localhost"
readonly edge_server_role="local-edge-server"
readonly edge_server_domains="snapflow.localhost"
readonly edge_server_ip_ranges="127.0.0.0/8,::1/128"
readonly edge_origin_root="local-origin-client-root"
readonly edge_origin_root_common_name="Snapflow Local Origin Client CA"
readonly edge_origin_role="local-origin-client"
readonly edge_origin_common_name="Snapflow Local Origin Client"

json_field() {
	sed -n "s/.*\"$1\": *\"\([^\"]*\)\".*/\1/p" "${init_file}" | head -n 1
}

generate_edge_root() {
	issuer="$1"
	common_name="$2"
	shift 2
	if ! bao read "${edge_pki_mount}/issuer/${issuer}" >/dev/null 2>&1; then
		bao write "${edge_pki_mount}/root/generate/internal" \
			common_name="${common_name}" \
			issuer_name="${issuer}" \
			key_type="${edge_key_type}" \
			key_bits="${edge_key_bits}" \
			ttl="${edge_root_ttl}" "$@" >/dev/null
	fi
}

write_approle() {
	bao write "auth/${approle_mount}/role/$1" \
		token_policies="$2" \
		token_ttl="$3" \
		token_max_ttl="$4" \
		secret_id_ttl=0 \
		secret_id_num_uses=0 >/dev/null
}

secret_id_is_valid() {
	[ -s "$2/secret-id" ] &&
		[ -n "$(bao write -format=json "auth/${approle_mount}/role/$1/secret-id/lookup" \
			secret_id=@"$2/secret-id")" ]
}

write_approle_credentials() {
	mkdir -p "$2"
	bao read -field=role_id "auth/${approle_mount}/role/$1/role-id" >"$2/role-id"
	if ! secret_id_is_valid "$1" "$2"; then
		bao write -f -field=secret_id "auth/${approle_mount}/role/$1/secret-id" >"$2/secret-id"
	fi
	chown -R "$3" "$2"
	chmod 0700 "$2"
	chmod 0600 "$2/role-id" "$2/secret-id"
}

umask 077
for _ in $(seq 1 "${startup_attempts}"); do
	if bao status >/dev/null 2>&1 || [ $? -eq 2 ]; then break; fi
	sleep 1
done
if bao status -format=json | grep -q '"initialized": false'; then
	bao operator init -key-shares="${unseal_shares}" -key-threshold="${unseal_shares}" \
		-format=json >"${init_file}"
fi
if bao status -format=json | grep -q '"sealed": true'; then
	bao operator unseal "$(sed -n '/"unseal_keys_b64"/{n;p;}' "${init_file}" | tr -d ' ",')" >/dev/null
fi
BAO_TOKEN="$(json_field root_token)"
export BAO_TOKEN

configure_tunnel_pki "${tunnel_root_common_name}" "${tunnel_root_issuer}"
configure_origin_pull_pki "${origin_pull_root_common_name}" "${origin_pull_root_issuer}"
configure_secret_engines
write_service_policies
ensure_keyrings "${keyring_key_id}"

if ! mount_exists "${edge_pki_mount}"; then
	bao secrets enable -path="${edge_pki_mount}" pki
fi
bao secrets tune -max-lease-ttl="${edge_root_ttl}" "${edge_pki_mount}"
generate_edge_root "${edge_server_root}" "${edge_server_root_common_name}" \
	permitted_dns_domains="${edge_server_permitted_domains}"
generate_edge_root "${edge_origin_root}" "${edge_origin_root_common_name}"

bao write "${edge_pki_mount}/roles/${edge_server_role}" \
	issuer_ref="${edge_server_root}" \
	allowed_domains="${edge_server_domains}" \
	allow_bare_domains=true \
	allow_subdomains=true \
	allow_wildcard_certificates=true \
	allow_localhost=true \
	allow_ip_sans=true \
	allowed_ip_sans_cidr="${edge_server_ip_ranges}" \
	key_type="${edge_key_type}" \
	key_bits="${edge_key_bits}" \
	key_usage="DigitalSignature" \
	server_flag=true \
	client_flag=false \
	no_store=true \
	ttl="${edge_leaf_ttl}" \
	max_ttl="${edge_leaf_ttl}" >/dev/null

bao write "${edge_pki_mount}/roles/${edge_origin_role}" \
	issuer_ref="${edge_origin_root}" \
	allowed_domains="${edge_origin_common_name}" \
	allow_bare_domains=true \
	enforce_hostnames=false \
	key_type="${edge_key_type}" \
	key_bits="${edge_key_bits}" \
	key_usage="DigitalSignature" \
	server_flag=false \
	client_flag=true \
	no_store=true \
	ttl="${edge_leaf_ttl}" \
	max_ttl="${edge_leaf_ttl}" >/dev/null

write_policy "${edge_policy}" <<POLICY
path "${edge_pki_mount}/issue/${edge_server_role}" {
  capabilities = ["update"]
}
path "${edge_pki_mount}/issue/${edge_origin_role}" {
  capabilities = ["update"]
}
POLICY

if ! bao auth list -format=json | grep -q "\"${approle_mount}/\""; then
	bao auth enable -path="${approle_mount}" approle
fi
write_approle "${api_role}" "${api_policies}" "${api_token_ttl}" "${api_token_max_ttl}"
write_approle "${edge_policy}" "${edge_policy}" "${edge_token_ttl}" "${edge_token_ttl}"
write_approle_credentials "${api_role}" "${api_credentials_dir}" "$(id -u openbao):$(id -g openbao)"
write_approle_credentials "${edge_policy}" "${edge_credentials_dir}" "$(stat -c '%u:%g' "$0")"

mkdir -p "$(dirname "${ca_path}")"
bao read -field=certificate "${pki_mount}/cert/ca" >"${ca_path}"
chmod 0644 "${ca_path}"
