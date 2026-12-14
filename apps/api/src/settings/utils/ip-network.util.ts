/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { isIPv4 } from 'node:net';
import {
	CIDR_SEPARATOR,
	IP_FAMILY,
} from '../../common/constants/ip-network.constants';
import { type IpNetwork, parseCidr } from '../../common/utils/ip-address.util';

const IPV4_SEPARATOR = '.';
const IPV6_SEPARATOR = ':';
const IPV6_ELISION = '::';
const IPV6_GROUPS = 8;
const BITS_PER_BYTE = 8;
const BYTES_PER_IPV6_GROUP = 2;
const HEXADECIMAL = 16;
const BYTE_MASK = 0xff;

function ipv4Bytes(address: string): number[] {
	return address.split(IPV4_SEPARATOR).map(Number);
}

function ipv6Bytes(address: string): number[] {
	const [head, tail] = address.includes(IPV6_ELISION)
		? address.split(IPV6_ELISION)
		: [address, null];
	const groups = (part: string): number[] =>
		part === ''
			? []
			: part.split(IPV6_SEPARATOR).flatMap((group) => {
					if (isIPv4(group)) return ipv4Bytes(group);
					const value = Number.parseInt(group, HEXADECIMAL);
					return [value >> BITS_PER_BYTE, value & BYTE_MASK];
				});
	const leading = groups(head);
	const trailing = tail === null ? [] : groups(tail);
	const elided =
		IPV6_GROUPS * BYTES_PER_IPV6_GROUP - leading.length - trailing.length;
	return [...leading, ...new Array<number>(elided).fill(0), ...trailing];
}

function addressBytes({ address, family }: IpNetwork): number[] {
	return family === IP_FAMILY.V4 ? ipv4Bytes(address) : ipv6Bytes(address);
}

export function parseIpNetwork(value: string): string {
	const network = parseCidr(value);
	addressBytes(network).forEach((byte, index) => {
		const networkBits = Math.min(
			Math.max(network.prefix - index * BITS_PER_BYTE, 0),
			BITS_PER_BYTE
		);
		const hostMask = BYTE_MASK >> networkBits;
		if ((byte & hostMask) !== 0) {
			throw new Error(`${value} has host bits set; use its network address`);
		}
	});
	return `${network.family}:${network.address}${CIDR_SEPARATOR}${network.prefix}`;
}
