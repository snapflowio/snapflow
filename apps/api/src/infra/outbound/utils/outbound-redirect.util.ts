/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	OUTBOUND_BODY_HEADERS,
	OUTBOUND_CREDENTIAL_HEADERS,
	OUTBOUND_GET_METHOD,
	OUTBOUND_HEAD_METHOD,
	OUTBOUND_MESSAGE,
	OUTBOUND_METHOD_PRESERVING_REDIRECTS,
	OUTBOUND_REDIRECT_STATUSES,
} from '../constants/outbound.constants';
import { OutboundDestinationError } from '../exceptions/outbound-destination.exception';
import type { OutboundHop, OutboundPolicy } from '../types/outbound.types';
import { parseOutboundUrl } from './outbound-url.util';

export function isRedirectStatus(status: number): boolean {
	return OUTBOUND_REDIRECT_STATUSES.has(status);
}

function redirectTarget(
	location: string | string[] | undefined,
	base: URL,
	policy: OutboundPolicy
): URL {
	const value = Array.isArray(location) ? location[0] : location;
	if (!value) {
		throw new OutboundDestinationError(
			OUTBOUND_MESSAGE.REDIRECT_WITHOUT_LOCATION
		);
	}
	const target = URL.parse(value, base);
	if (!target) throw new OutboundDestinationError(OUTBOUND_MESSAGE.INVALID_URL);
	target.hash = '';
	return parseOutboundUrl(target, policy);
}

function withoutHeaders(
	headers: Readonly<Record<string, string>>,
	names: readonly string[]
): Record<string, string> {
	return Object.fromEntries(
		Object.entries(headers).filter(
			([name]) => !names.includes(name.toLowerCase())
		)
	);
}

export function redirectHop(
	hop: OutboundHop,
	status: number,
	location: string | string[] | undefined,
	policy: OutboundPolicy
): OutboundHop {
	const url = redirectTarget(location, hop.url, policy);
	const keepsMethod =
		OUTBOUND_METHOD_PRESERVING_REDIRECTS.has(status) ||
		hop.method === OUTBOUND_HEAD_METHOD;
	let headers = hop.headers;
	if (url.origin !== hop.url.origin) {
		headers = withoutHeaders(headers, OUTBOUND_CREDENTIAL_HEADERS);
	}
	if (keepsMethod) return { url, method: hop.method, headers, body: hop.body };
	return {
		url,
		method: OUTBOUND_GET_METHOD,
		headers: withoutHeaders(headers, OUTBOUND_BODY_HEADERS),
	};
}
