/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { isIP } from 'node:net';
import ipaddr from 'ipaddr.js';
import { IP_FAMILY_PREFIX_BITS } from '../../../common/constants/ip-network.constants';
import { isPublicIpAddress } from '../../../common/utils/ip-address.util';
import {
	OUTBOUND_METADATA_ADDRESSES,
	OUTBOUND_PUBLIC_RANGE,
} from '../constants/outbound.constants';
import type { OutboundAddress, OutboundNetwork } from '../types/outbound.types';

const METADATA_ADDRESSES: ReadonlySet<string> = new Set(
	OUTBOUND_METADATA_ADDRESSES.map((address) =>
		ipaddr.process(address).toNormalizedString()
	)
);

export function isIpLiteral(value: string): boolean {
	return isIP(value) !== 0;
}

export function outboundNetworkOf(value: string): OutboundNetwork {
	if (ipaddr.isValidCIDR(value)) return ipaddr.parseCIDR(value);
	const address = ipaddr.parse(value);
	return [address, IP_FAMILY_PREFIX_BITS[address.kind()]];
}

function inNetworks(
	address: OutboundAddress,
	networks: readonly OutboundNetwork[]
): boolean {
	return networks.some(
		([network, prefix]) =>
			network.kind() === address.kind() && address.match(network, prefix)
	);
}

export function isAllowedAddress(
	value: string,
	allowedNetworks: readonly OutboundNetwork[]
): boolean {
	if (!isIpLiteral(value)) return false;
	const address = ipaddr.process(value);
	if (METADATA_ADDRESSES.has(address.toNormalizedString())) return false;
	if (inNetworks(address, allowedNetworks)) return true;
	return (
		address.range() === OUTBOUND_PUBLIC_RANGE &&
		isPublicIpAddress(address.toString())
	);
}
