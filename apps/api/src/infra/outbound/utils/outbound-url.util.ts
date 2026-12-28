/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	OUTBOUND_MESSAGE,
	OUTBOUND_PROTOCOL,
} from '../constants/outbound.constants';
import { OutboundDestinationError } from '../exceptions/outbound-destination.exception';
import type { OutboundPolicy } from '../types/outbound.types';
import { isAllowedAddress, isIpLiteral } from './outbound-address.util';

const IPV6_BRACKETS = /^\[(?<address>.+)\]$/;

export function bareHostname(hostname: string): string {
	return IPV6_BRACKETS.exec(hostname)?.groups?.address ?? hostname;
}

export function isRejectedLiteral(
	hostname: string,
	policy: OutboundPolicy
): boolean {
	const host = bareHostname(hostname);
	return isIpLiteral(host) && !isAllowedAddress(host, policy.allowedNetworks);
}

function allowedProtocols(policy: OutboundPolicy): readonly string[] {
	return policy.allowHttp
		? [OUTBOUND_PROTOCOL.HTTPS, OUTBOUND_PROTOCOL.HTTP]
		: [OUTBOUND_PROTOCOL.HTTPS];
}

export function parseOutboundUrl(
	value: string | URL,
	policy: OutboundPolicy
): URL {
	const url = URL.parse(value);
	if (!url) throw new OutboundDestinationError(OUTBOUND_MESSAGE.INVALID_URL);
	const protocols = allowedProtocols(policy);
	if (!protocols.includes(url.protocol)) {
		throw new OutboundDestinationError(
			`The URL must use ${protocols.join(' or ')}`
		);
	}
	if (url.username || url.password || url.hash) {
		throw new OutboundDestinationError(
			OUTBOUND_MESSAGE.CREDENTIALS_OR_FRAGMENT
		);
	}
	if (isRejectedLiteral(url.hostname, policy)) {
		throw new OutboundDestinationError(OUTBOUND_MESSAGE.PRIVATE_LITERAL);
	}
	return url;
}
