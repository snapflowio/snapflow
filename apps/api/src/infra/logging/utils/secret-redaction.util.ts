/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DEPLOY_WEBHOOK_PATH } from '../../../auto-deploy/constants/auto-deploy-route.constants';
import { isRecord } from '../../../common/utils/is-record.util';

export const REDACTED_LOG_VALUE = '[Redacted]';

const SENSITIVE_KEY =
	/token|secret|signature|password|credential|key|code|otp|session|auth|^sig$/i;
const IDENTIFIER_KEY = /ids?$/i;
const SENSITIVE_HEADER =
	/token|secret|signature|password|credential|key|session|auth|cookie/i;
const SENSITIVE_PATH_PARENTS: ReadonlySet<string> = new Set([
	'access-grants',
	DEPLOY_WEBHOOK_PATH,
]);
const QUERY_SEPARATOR = '?';
const PATH_SEPARATOR = '/';
const QUERY_PAIR_SEPARATOR = '&';
const QUERY_VALUE_SEPARATOR = '=';

export function redactUrl(url: string): string {
	const queryStart = url.indexOf(QUERY_SEPARATOR);
	const path = queryStart < 0 ? url : url.slice(0, queryStart);
	const redactedPath = redactedSegments(path.split(PATH_SEPARATOR)).join(
		PATH_SEPARATOR
	);
	if (queryStart < 0) return redactedPath;
	return [redactedPath, redactQuery(url.slice(queryStart + 1))].join(
		QUERY_SEPARATOR
	);
}

export function redactQuery(query: string): string {
	return query
		.split(QUERY_PAIR_SEPARATOR)
		.map((pair) => {
			const valueStart = pair.indexOf(QUERY_VALUE_SEPARATOR);
			const key = valueStart < 0 ? pair : pair.slice(0, valueStart);
			return isSensitiveKey(key)
				? [key, REDACTED_LOG_VALUE].join(QUERY_VALUE_SEPARATOR)
				: pair;
		})
		.join(QUERY_PAIR_SEPARATOR);
}

export function redactHeaders(
	headers: Readonly<Record<string, unknown>>
): Record<string, unknown> {
	return Object.fromEntries(
		Object.entries(headers).map(([name, value]) => [
			name,
			SENSITIVE_HEADER.test(name) ? REDACTED_LOG_VALUE : value,
		])
	);
}

export function redactSecretValues(value: unknown): unknown {
	if (Array.isArray(value)) return redactedSegments(value);
	if (!isRecord(value)) return value;
	return Object.fromEntries(
		Object.entries(value).map(([key, entry]) => [
			key,
			isSensitiveKey(key) ? REDACTED_LOG_VALUE : redactSecretValues(entry),
		])
	);
}

function redactedSegments(segments: readonly unknown[]): unknown[] {
	return segments.map((segment, index) => {
		const parent = segments[index - 1];
		return typeof parent === 'string' && SENSITIVE_PATH_PARENTS.has(parent)
			? REDACTED_LOG_VALUE
			: redactSecretValues(segment);
	});
}

function isSensitiveKey(key: string): boolean {
	try {
		const name = decodeURIComponent(key);
		return SENSITIVE_KEY.test(name) && !IDENTIFIER_KEY.test(name);
	} catch (error) {
		if (!(error instanceof URIError)) throw error;
		return true;
	}
}
