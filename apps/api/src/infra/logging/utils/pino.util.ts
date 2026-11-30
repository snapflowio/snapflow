/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import pino, { type SerializedRequest, TransportSingleOptions } from 'pino';
import { API_KEY_HEADER } from '../../../auth/constants/api-key.constants';
import { CustomHeaders } from '../../../common/constants/header.constants';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { CLOUDFLARE_WEBHOOK_AUTH_HEADER } from '../../../custom-domain/constants/custom-domain.constants';
import { MACHINE_PROOF_HEADER } from '../../../machine/constants/machine-session.constants';
import { EDGE_SESSION_HEADER } from '../../../networking/constants/edge.constants';

const REDACTED_LOG_VALUE = '[Redacted]';
const SENSITIVE_REQUEST_HEADERS = [
	'authorization',
	'cookie',
	'proxy-authorization',
	MACHINE_PROOF_HEADER,
	API_KEY_HEADER,
	EDGE_SESSION_HEADER.token,
	CLOUDFLARE_WEBHOOK_AUTH_HEADER,
	CustomHeaders.DEVELOPMENT_ENROLLMENT_SECRET.name,
];
const SENSITIVE_HTTP_LOG_PATHS = [
	...SENSITIVE_REQUEST_HEADERS.map(
		(header) => `req.headers[${JSON.stringify(header.toLowerCase())}]`
	),
	'req.body',
	'res.body',
	'res.headers["set-cookie"]',
];
const SENSITIVE_KEY =
	/token|secret|signature|password|credential|key|code|otp|session|auth|^sig$/i;
const IDENTIFIER_KEY = /ids?$/i;
const SENSITIVE_PATH_PARENTS: ReadonlySet<string> = new Set(['access-grants']);
const QUERY_SEPARATOR = '?';
const PATH_SEPARATOR = '/';
const QUERY_PAIR_SEPARATOR = '&';
const QUERY_VALUE_SEPARATOR = '=';
const STACK_FRAME_MARKER = 'at ';
const LINE_BREAK = '\n';
const CONTEXT_MESSAGE_DETAIL_ARGUMENTS = 3;
const MESSAGE_DETAIL_ARGUMENTS = 2;

type LogContext = Record<string, unknown>;

interface SwappedArguments {
	context: LogContext;
	message: string;
}

export function getPinoRedaction() {
	return {
		censor: REDACTED_LOG_VALUE,
		paths: [...SENSITIVE_HTTP_LOG_PATHS],
	};
}

export function redactRequestSecrets(request: SerializedRequest): LogContext {
	return {
		...request,
		url: redactedUrl(request.url),
		query: redactedValue(request.query),
		params: redactedValue(request.params),
	};
}

function redactedSegments(segments: readonly unknown[]): unknown[] {
	return segments.map((segment, index) => {
		const parent = segments[index - 1];
		return typeof parent === 'string' && SENSITIVE_PATH_PARENTS.has(parent)
			? REDACTED_LOG_VALUE
			: redactedValue(segment);
	});
}

function redactedUrl(url: string): string {
	const queryStart = url.indexOf(QUERY_SEPARATOR);
	const path = queryStart < 0 ? url : url.slice(0, queryStart);
	const redactedPath = redactedSegments(path.split(PATH_SEPARATOR)).join(
		PATH_SEPARATOR
	);
	if (queryStart < 0) return redactedPath;
	const pairs = url
		.slice(queryStart + 1)
		.split(QUERY_PAIR_SEPARATOR)
		.map((pair) => {
			const valueStart = pair.indexOf(QUERY_VALUE_SEPARATOR);
			const key = valueStart < 0 ? pair : pair.slice(0, valueStart);
			return isSensitiveKey(key)
				? [key, REDACTED_LOG_VALUE].join(QUERY_VALUE_SEPARATOR)
				: pair;
		});
	return [redactedPath, pairs.join(QUERY_PAIR_SEPARATOR)].join(QUERY_SEPARATOR);
}

function redactedValue(value: unknown): unknown {
	if (Array.isArray(value)) return redactedSegments(value);
	if (!isPlainObject(value)) return value;
	return Object.fromEntries(
		Object.entries(value).map(([key, entry]) => [
			key,
			isSensitiveKey(key) ? REDACTED_LOG_VALUE : redactedValue(entry),
		])
	);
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

export function swapMessageAndObject(
	this: pino.Logger,
	args: Parameters<pino.LogFn>,
	method: pino.LogFn
): void {
	const values: readonly unknown[] = args;
	const [first, second, third] = values;
	if (isPlainObject(first)) {
		const contextual = swapped(second, third);
		if (contextual) {
			method.apply(this, [
				{ ...first, ...contextual.context },
				contextual.message,
				...values.slice(CONTEXT_MESSAGE_DETAIL_ARGUMENTS),
			]);
			return;
		}
	}
	const plain = swapped(first, second);
	if (plain) {
		method.apply(this, [
			plain.context,
			plain.message,
			...values.slice(MESSAGE_DETAIL_ARGUMENTS),
		]);
		return;
	}
	method.apply(this, args);
}

function swapped(message: unknown, detail: unknown): SwappedArguments | null {
	if (typeof message !== 'string') return null;
	const context = detailContext(detail);
	return context ? { context, message } : null;
}

function detailContext(detail: unknown): LogContext | null {
	if (detail instanceof Error) return { err: detail };
	if (isPlainObject(detail)) return detail;
	if (isStackTrace(detail)) return { stack: detail };
	return null;
}

function isPlainObject(value: unknown): value is LogContext {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStackTrace(value: unknown): value is string {
	return (
		typeof value === 'string' &&
		value.includes(LINE_BREAK) &&
		value.includes(STACK_FRAME_MARKER)
	);
}

type LogConfig = ReturnType<typeof TypedConfigService.prototype.get<'log'>>;

export function getPinoTransport(
	logConfig: LogConfig
): TransportSingleOptions<Record<string, unknown>> | undefined {
	if (!logConfig.pretty) return undefined;
	return {
		target: 'pino-pretty',
		options: {
			colorize: true,
			singleLine: true,
			ignore: 'pid,hostname',
		},
	};
}
