/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BlockList, isIP, SocketAddress } from 'node:net';
import { normalizeIP } from '@better-auth/core/utils/ip';
import {
	CIDR_SEPARATOR,
	GLOBAL_UNICAST_IPV6_NETWORK,
	HOST_URL_PREFIX,
	IP_FAMILY,
	IP_FAMILY_PREFIX_BITS,
	IP_VERSION_FAMILY,
	IPV6_HOST_BRACKETS,
	type IpFamily,
	LOCAL_HOSTNAME,
	LOOPBACK_NETWORKS,
	NON_PUBLIC_HOSTNAME_SUFFIXES,
	NON_PUBLIC_NETWORKS,
} from '../constants/ip-network.constants';

const IPV4_MAPPED_IPV6_PREFIX = '::ffff:';
const RATE_LIMITED_IPV6_PREFIX_BITS = 64;
const DECIMAL_PREFIX_PATTERN = /^(0|[1-9]\d*)$/;

export type IpNetwork = (typeof NON_PUBLIC_NETWORKS)[number];

export function networkBlockList(networks: readonly IpNetwork[]): BlockList {
	return networks.reduce((list, network) => {
		list.addSubnet(network.address, network.prefix, network.family);
		return list;
	}, new BlockList());
}

const NON_PUBLIC_ADDRESSES = networkBlockList(NON_PUBLIC_NETWORKS);
const LOOPBACK_ADDRESSES = networkBlockList(LOOPBACK_NETWORKS);
const GLOBAL_UNICAST_IPV6_ADDRESSES = networkBlockList([
	GLOBAL_UNICAST_IPV6_NETWORK,
]);

export function parseCidr(value: string): IpNetwork {
	const [address, prefix, ...extra] = value.split(CIDR_SEPARATOR);
	const family = ipFamily(address);
	if (
		!family ||
		extra.length > 0 ||
		prefix === undefined ||
		!DECIMAL_PREFIX_PATTERN.test(prefix) ||
		Number(prefix) > IP_FAMILY_PREFIX_BITS[family]
	) {
		throw new Error(`${value} is not an address/prefix network`);
	}
	return {
		address: new SocketAddress({ address, family }).address,
		prefix: Number(prefix),
		family,
	};
}

export function overlappingNetwork(
	network: IpNetwork,
	networks: readonly IpNetwork[]
): IpNetwork | undefined {
	const own = networkBlockList([network]);
	return networks.find(
		(candidate) =>
			candidate.family === network.family &&
			(own.check(candidate.address, candidate.family) ||
				networkBlockList([candidate]).check(network.address, network.family))
	);
}

export function unmappedIpAddress(address: string): string {
	return address.startsWith(IPV4_MAPPED_IPV6_PREFIX)
		? address.slice(IPV4_MAPPED_IPV6_PREFIX.length)
		: address;
}

export function rateLimitAddress(address: string | undefined): string {
	return normalizeIP(address ?? '', {
		ipv6Subnet: RATE_LIMITED_IPV6_PREFIX_BITS,
	});
}

export function ipFamily(address: string): IpFamily | undefined {
	return IP_VERSION_FAMILY.get(isIP(address));
}

export function publicIpv4Address(address: string | undefined): string | null {
	if (!address) return null;
	const unmapped = unmappedIpAddress(address);
	return ipFamily(unmapped) === IP_FAMILY.V4 && isPublicIpAddress(unmapped)
		? unmapped
		: null;
}

function hostnameOf(host: string): string | null {
	if (!URL.canParse(`${HOST_URL_PREFIX}${host}`)) return null;
	return new URL(`${HOST_URL_PREFIX}${host}`).hostname
		.replace(IPV6_HOST_BRACKETS, '')
		.toLowerCase();
}

export function isPublicHost(host: string): boolean {
	const hostname = hostnameOf(host);
	if (!hostname) return false;
	if (ipFamily(hostname)) return isPublicIpAddress(unmappedIpAddress(hostname));
	return (
		hostname !== LOCAL_HOSTNAME &&
		hostname.includes('.') &&
		!NON_PUBLIC_HOSTNAME_SUFFIXES.some((suffix) => hostname.endsWith(suffix))
	);
}

export function isPublicIpAddress(address: string): boolean {
	const family = ipFamily(address);
	if (family === undefined || NON_PUBLIC_ADDRESSES.check(address, family)) {
		return false;
	}
	return (
		family !== IP_FAMILY.V6 ||
		GLOBAL_UNICAST_IPV6_ADDRESSES.check(address, family)
	);
}

export function isLoopbackHostname(hostname: string): boolean {
	const normalized = hostname.replace(IPV6_HOST_BRACKETS, '').toLowerCase();
	if (normalized === LOCAL_HOSTNAME) return true;
	const family = ipFamily(normalized);
	return family !== undefined && LOOPBACK_ADDRESSES.check(normalized, family);
}
