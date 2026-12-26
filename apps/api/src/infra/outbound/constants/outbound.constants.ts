/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';

export const OUTBOUND_PROTOCOL = {
	HTTPS: 'https:',
	HTTP: 'http:',
} as const;

export const OUTBOUND_DNS = {
	timeoutMilliseconds: 2 * MILLISECONDS_PER_SECOND,
	tries: 2,
} as const;

export const OUTBOUND_DNS_FAMILY = { V4: 4, V6: 6 } as const;

export const OUTBOUND_DEFAULTS = {
	connectTimeoutMilliseconds: 5 * MILLISECONDS_PER_SECOND,
	totalTimeoutMilliseconds: 30 * MILLISECONDS_PER_SECOND,
	maxResponseBytes: 1_024 * 1_024,
	maxRedirects: 5,
} as const;

export const OUTBOUND_PUBLIC_RANGE = 'unicast';

export const OUTBOUND_METADATA_ADDRESSES: readonly string[] = [
	'169.254.169.254',
	'169.254.170.2',
	'169.254.169.123',
	'100.100.100.200',
	'fd00:ec2::254',
	'fd00:ec2::23',
];

export const OUTBOUND_HOST_HEADER = 'host';

export const OUTBOUND_LOCATION_HEADER = 'location';

export const OUTBOUND_REDIRECT_STATUSES: ReadonlySet<number> = new Set([
	301, 302, 303, 307, 308,
]);

export const OUTBOUND_METHOD_PRESERVING_REDIRECTS: ReadonlySet<number> =
	new Set([307, 308]);

export const OUTBOUND_GET_METHOD = 'GET';

export const OUTBOUND_HEAD_METHOD = 'HEAD';

export const OUTBOUND_DELETE_METHOD = 'DELETE';

export const OUTBOUND_BODY_HEADERS: readonly string[] = [
	'content-length',
	'content-type',
	'content-encoding',
	'transfer-encoding',
];

export const OUTBOUND_CREDENTIAL_HEADERS: readonly string[] = [
	'authorization',
	'cookie',
	'proxy-authorization',
];

export const OUTBOUND_MESSAGE = {
	INVALID_URL: 'The URL is not a valid URL',
	CREDENTIALS_OR_FRAGMENT: 'The URL must not carry credentials or a fragment',
	PRIVATE_LITERAL: 'The URL points to a private or reserved address',
	PRIVATE_RESOLVED: 'The URL resolves to a private or reserved address',
	UNRESOLVED: 'The URL host did not resolve',
	HOST_OVERRIDE: 'The Host header cannot be set on outbound requests',
	REDIRECT_WITHOUT_LOCATION: 'The redirect response has no Location header',
	TOO_MANY_REDIRECTS: 'The URL redirected too many times',
} as const;
