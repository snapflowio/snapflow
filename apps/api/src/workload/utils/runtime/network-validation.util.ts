/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	MAXIMUM_DOMAIN_ALLOW_LIST_ENTRIES,
	MAXIMUM_NETWORK_ALLOW_LIST_ENTRIES,
} from '@snapflow/schemas/workload/constants/network.constants';
import {
	canonicalAllowListDomain,
	isAllowListDomain,
	splitAllowList,
} from '@snapflow/schemas/workload/utils/allow-list.util';
import {
	CIDR_SEPARATOR,
	IP_FAMILY,
	NON_PUBLIC_NETWORKS,
} from '../../../common/constants/ip-network.constants';
import {
	type IpNetwork,
	overlappingNetwork,
	parseCidr,
} from '../../../common/utils/ip-address.util';
import { NETWORK_ALLOW_LIST_EXAMPLE_ENTRY } from '../../constants/network.constants';

const PROTECTED_NETWORKS = NON_PUBLIC_NETWORKS.filter(
	({ family }) => family === IP_FAMILY.V4
);

function parseIpv4Network(network: string): IpNetwork {
	let parsed: IpNetwork;
	try {
		parsed = parseCidr(network);
	} catch (error) {
		throw new Error(
			`Invalid network "${network}". Use an IPv4 CIDR range such as ${NETWORK_ALLOW_LIST_EXAMPLE_ENTRY}`,
			{ cause: error }
		);
	}
	if (parsed.family !== IP_FAMILY.V4) {
		throw new Error(`Invalid network "${network}". Must be an IPv4 CIDR range`);
	}
	return parsed;
}

function allowListEntries(
	allowList: string,
	canonical: (entry: string) => string
): string[] {
	return [...new Set(splitAllowList(allowList).map(canonical))];
}

export function validateNetworkAllowList(networkAllowList: string): void {
	const networks = allowListEntries(networkAllowList, (entry) => entry);

	for (const network of networks) {
		const protectedNetwork = overlappingNetwork(
			parseIpv4Network(network),
			PROTECTED_NETWORKS
		);
		if (protectedNetwork) {
			throw new Error(
				`Network allow-list entry "${network}" overlaps protected destination ${protectedNetwork.address}${CIDR_SEPARATOR}${protectedNetwork.prefix}`
			);
		}
	}

	if (networks.length > MAXIMUM_NETWORK_ALLOW_LIST_ENTRIES) {
		throw new Error(
			`Network allow list cannot contain more than ${MAXIMUM_NETWORK_ALLOW_LIST_ENTRIES} networks`
		);
	}
}

export function validateDomainAllowList(domainAllowList: string): void {
	const domains = allowListEntries(domainAllowList, canonicalAllowListDomain);

	for (const domain of domains) {
		if (!isAllowListDomain(domain)) {
			throw new Error(
				`Invalid domain: "${domain}". Must be a valid domain name`
			);
		}
	}

	if (domains.length > MAXIMUM_DOMAIN_ALLOW_LIST_ENTRIES) {
		throw new Error(
			`Domain allow list cannot contain more than ${MAXIMUM_DOMAIN_ALLOW_LIST_ENTRIES} domains`
		);
	}
}
