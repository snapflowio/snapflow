/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import ipaddr from 'ipaddr.js';
import {
	CIDR_SEPARATOR,
	IP_FAMILY,
} from '../../common/constants/ip-network.constants';
import { parseCidr } from '../../common/utils/ip-address.util';

export function parseIpNetwork(value: string): string {
	const network = parseCidr(value);
	const cidr = `${network.address}${CIDR_SEPARATOR}${network.prefix}`;
	const networkAddress =
		network.family === IP_FAMILY.V4
			? ipaddr.IPv4.networkAddressFromCIDR(cidr)
			: ipaddr.IPv6.networkAddressFromCIDR(cidr);
	if (
		ipaddr.parse(network.address).toNormalizedString() !==
		networkAddress.toNormalizedString()
	) {
		throw new Error(`${value} has host bits set; use its network address`);
	}
	return `${network.family}:${cidr}`;
}
