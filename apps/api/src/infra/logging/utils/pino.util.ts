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
import { isRecord } from '../../../common/utils/is-record.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { CLOUDFLARE_WEBHOOK_AUTH_HEADER } from '../../../domain/constants/domain.constants';
import { MACHINE_PROOF_HEADER } from '../../../machine/constants/machine-session.constants';
import { EDGE_SESSION_HEADER } from '../../../networking/constants/edge.constants';
import {
	REDACTED_LOG_VALUE,
	redactHeaders,
	redactSecretValues,
	redactUrl,
} from './secret-redaction.util';

const SENSITIVE_REQUEST_HEADERS = [
	'authorization',
	'cookie',
	'proxy-authorization',
	MACHINE_PROOF_HEADER,
	API_KEY_HEADER,
	EDGE_SESSION_HEADER.token,
	CustomHeaders.DEVELOPMENT_ENROLLMENT_SECRET.name,
	CustomHeaders.SSH_ACCESS_TOKEN.name,
	CLOUDFLARE_WEBHOOK_AUTH_HEADER,
];
const SENSITIVE_HTTP_LOG_PATHS = [
	...SENSITIVE_REQUEST_HEADERS.map(
		(header) => `req.headers[${JSON.stringify(header.toLowerCase())}]`
	),
	'req.body',
	'res.body',
	'res.headers["set-cookie"]',
];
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
		headers: redactHeaders(request.headers),
		url: redactUrl(request.url),
		query: redactSecretValues(request.query),
		params: redactSecretValues(request.params),
	};
}

export function swapMessageAndObject(
	this: pino.Logger,
	args: Parameters<pino.LogFn>,
	method: pino.LogFn
): void {
	const values: readonly unknown[] = args;
	const [first, second, third] = values;
	if (isRecord(first)) {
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
	if (isRecord(detail)) return detail;
	if (isStackTrace(detail)) return { stack: detail };
	return null;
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
