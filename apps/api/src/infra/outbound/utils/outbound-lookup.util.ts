/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { LookupAddress, LookupOptions } from 'node:dns';
import { Resolver } from 'node:dns/promises';
import { isIP, type LookupFunction } from 'node:net';
import {
	OUTBOUND_DNS,
	OUTBOUND_DNS_FAMILY,
	OUTBOUND_MESSAGE,
} from '../constants/outbound.constants';
import { OutboundDestinationError } from '../exceptions/outbound-destination.exception';
import type { OutboundPolicy } from '../types/outbound.types';
import { isAllowedAddress } from './outbound-address.util';
import { bareHostname } from './outbound-url.util';

type DnsFamily = (typeof OUTBOUND_DNS_FAMILY)[keyof typeof OUTBOUND_DNS_FAMILY];
type LookupFamily = NonNullable<LookupOptions['family']>;
type AllowedAddresses = [LookupAddress, ...LookupAddress[]];

const LOOKUP_FAMILY: ReadonlyMap<LookupFamily, DnsFamily> = new Map<
	LookupFamily,
	DnsFamily
>([
	[OUTBOUND_DNS_FAMILY.V4, OUTBOUND_DNS_FAMILY.V4],
	[OUTBOUND_DNS_FAMILY.V6, OUTBOUND_DNS_FAMILY.V6],
	['IPv4', OUTBOUND_DNS_FAMILY.V4],
	['IPv6', OUTBOUND_DNS_FAMILY.V6],
]);

const resolver = new Resolver({
	timeout: OUTBOUND_DNS.timeoutMilliseconds,
	tries: OUTBOUND_DNS.tries,
});

async function resolveFamily(
	hostname: string,
	family: DnsFamily
): Promise<LookupAddress[]> {
	const addresses =
		family === OUTBOUND_DNS_FAMILY.V4
			? await resolver.resolve4(hostname)
			: await resolver.resolve6(hostname);
	return addresses.map((address) => ({ address, family }));
}

async function resolveAddresses(
	hostname: string,
	family: LookupOptions['family']
): Promise<LookupAddress[]> {
	const literalFamily = isIP(hostname);
	if (literalFamily) return [{ address: hostname, family: literalFamily }];
	const requested =
		family === undefined ? undefined : LOOKUP_FAMILY.get(family);
	const queries: Promise<LookupAddress[]>[] = [];
	if (requested !== OUTBOUND_DNS_FAMILY.V6) {
		queries.push(resolveFamily(hostname, OUTBOUND_DNS_FAMILY.V4));
	}
	if (requested !== OUTBOUND_DNS_FAMILY.V4) {
		queries.push(resolveFamily(hostname, OUTBOUND_DNS_FAMILY.V6));
	}
	const settled = await Promise.allSettled(queries);
	const addresses = settled.flatMap((result) =>
		result.status === 'fulfilled' ? result.value : []
	);
	if (addresses.length > 0) return addresses;
	throw new OutboundDestinationError(OUTBOUND_MESSAGE.UNRESOLVED, {
		cause: settled.find((result) => result.status === 'rejected')?.reason,
	});
}

export async function resolveAllowedAddresses(
	hostname: string,
	policy: OutboundPolicy,
	family?: LookupOptions['family']
): Promise<AllowedAddresses> {
	const addresses = await resolveAddresses(bareHostname(hostname), family);
	const [first, ...rest] = addresses;
	if (!first) throw new OutboundDestinationError(OUTBOUND_MESSAGE.UNRESOLVED);
	if (
		addresses.some(
			({ address }) => !isAllowedAddress(address, policy.allowedNetworks)
		)
	) {
		throw new OutboundDestinationError(OUTBOUND_MESSAGE.PRIVATE_RESOLVED);
	}
	return [first, ...rest];
}

export function guardedLookup(policy: OutboundPolicy): LookupFunction {
	return (hostname, options, callback) => {
		resolveAllowedAddresses(hostname, policy, options.family).then(
			(addresses) => {
				if (options.all) callback(null, addresses);
				else callback(null, addresses[0].address, addresses[0].family);
			},
			(error: Error) => callback(error, [])
		);
	};
}
