/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createHash } from 'node:crypto';
import type { IncomingHttpHeaders } from 'node:http';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { InjectRedis } from '@nestjs-modules/ioredis';
import { SECURE_COOKIE_PREFIX } from 'better-auth/cookies';
import { fromNodeHeaders } from 'better-auth/node';
import { parseCookies } from 'better-call';
import type { Request } from 'express';
import { Redis } from 'ioredis';
import { AuthMethod } from '../../../auth/constants/auth-method.constants';
import {
	apiKeyFromHeaders,
	readCredentialHeaders,
} from '../../../auth/utils/api-key-header.util';
import { THROTTLER_REDIS_CONNECTION } from '../../redis/constants/redis.constants';
import { incrementInFixedWindow } from '../../redis/utils/redis-window-counter.util';
import {
	FAILED_AUTHENTICATION_KEY_PREFIX,
	PROVEN_CREDENTIAL,
	RATE_LIMIT_POLICY,
} from '../constants/rate-limit-policy.constants';
import { FailedAuthenticationBlockedException } from '../exceptions/failed-authentication-blocked.exception';

const { limit, ttlSeconds } = RATE_LIMIT_POLICY.failedAuthentication;

const SESSION_COOKIE_NAMES = PROVEN_CREDENTIAL.cookiePrefixes.flatMap(
	(prefix) => {
		const name = `${prefix}.${PROVEN_CREDENTIAL.sessionCookieName}`;
		return [name, `${SECURE_COOKIE_PREFIX}${name}`];
	}
);

const SESSION_ONLY: readonly AuthMethod[] = [AuthMethod.SESSION];

function sessionCredential(
	nodeHeaders: IncomingHttpHeaders,
	bearer?: string | null
): string | undefined {
	const cookies = parseCookies(nodeHeaders.cookie ?? '');
	const values = [
		...new Set(
			[bearer, ...SESSION_COOKIE_NAMES.map((name) => cookies.get(name))].filter(
				(value): value is string => Boolean(value)
			)
		),
	];
	return values.length > 1 ? JSON.stringify(values) : values[0];
}

function headerCredentials(
	nodeHeaders: IncomingHttpHeaders
): string | undefined {
	const headers = fromNodeHeaders(nodeHeaders);
	const parts = [
		nodeHeaders.authorization,
		...PROVEN_CREDENTIAL.headers.map((name) => headers.get(name)),
		sessionCredential(nodeHeaders),
	];
	return parts.some(Boolean) ? JSON.stringify(parts) : undefined;
}

export function evaluatedCredential(
	nodeHeaders: IncomingHttpHeaders,
	methods: readonly AuthMethod[]
): string | undefined {
	const headers = fromNodeHeaders(nodeHeaders);
	const apiKey = apiKeyFromHeaders(headers);
	if (apiKey && methods.includes(AuthMethod.API_KEY)) return apiKey;
	if (!methods.includes(AuthMethod.SESSION)) return undefined;
	return sessionCredential(nodeHeaders, readCredentialHeaders(headers).bearer);
}

export function presentedCredential(
	nodeHeaders: IncomingHttpHeaders,
	handshakeToken: string
): string | undefined {
	return handshakeToken || evaluatedCredential(nodeHeaders, SESSION_ONLY);
}

function provenCredentialKey(credential: string | undefined): string | null {
	if (!credential) return null;
	const digest = createHash(PROVEN_CREDENTIAL.digestAlgorithm)
		.update(credential)
		.digest(PROVEN_CREDENTIAL.digestEncoding);
	return `${PROVEN_CREDENTIAL.keyPrefix}${digest}`;
}

@Injectable()
export class FailedAuthenticationLimiter {
	constructor(
		@InjectRedis(THROTTLER_REDIS_CONNECTION) private readonly redis: Redis
	) {}

	guard<T>(
		request: Request,
		authenticate: () => Promise<T>,
		credential = headerCredentials(request.headers)
	): Promise<T> {
		return this.guardAddress(request.ip, authenticate, credential);
	}

	async guardAddress<T>(
		address: string | undefined,
		authenticate: () => Promise<T>,
		credential?: string
	): Promise<T> {
		const key = `${FAILED_AUTHENTICATION_KEY_PREFIX}${address ?? ''}`;
		const provenKey = provenCredentialKey(credential);
		const [failures, proven = null] = await this.redis.mget(
			provenKey ? [key, provenKey] : [key]
		);
		if (Number(failures) >= limit && proven === null) {
			const remaining = await this.redis.ttl(key);
			throw new FailedAuthenticationBlockedException(
				remaining > 0 ? remaining : ttlSeconds
			);
		}
		try {
			const authenticated = await authenticate();
			if (provenKey && proven === null) {
				await this.redis.set(
					provenKey,
					PROVEN_CREDENTIAL.value,
					'EX',
					PROVEN_CREDENTIAL.ttlSeconds
				);
			}
			return authenticated;
		} catch (error) {
			if (error instanceof UnauthorizedException) {
				await incrementInFixedWindow(this.redis, key, ttlSeconds);
				if (provenKey) await this.redis.del(provenKey);
			}
			throw error;
		}
	}
}
