/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { HttpStatus } from '@nestjs/common';
import * as z from 'zod';
import type { OutboundResponse } from '../../infra/outbound/types/outbound.types';
import {
	AUTHENTICATE_HEADER,
	REGISTRY_AUTH,
} from '../constants/oci-registry.constants';

export interface RegistryBasicCredentials {
	username: string;
	password: string;
}

const tokenResponseSchema = z.object({
	token: z.string().optional(),
	access_token: z.string().optional(),
});

export function responseHeader(
	response: OutboundResponse,
	name: string
): string | undefined {
	const value = response.headers[name];
	return Array.isArray(value) ? value[0] : value;
}

export function basicAuthorization({
	username,
	password,
}: RegistryBasicCredentials): string {
	return `${REGISTRY_AUTH.BASIC_SCHEME} ${Buffer.from(`${username}:${password}`).toString(REGISTRY_AUTH.CREDENTIAL_ENCODING)}`;
}

export function bearerAuthorization(token: string): string {
	return `${REGISTRY_AUTH.BEARER_SCHEME} ${token}`;
}

export function bearerTokenUrl(
	challenge: OutboundResponse,
	account?: string
): URL | null {
	return bearerChallengeUrl(
		responseHeader(challenge, AUTHENTICATE_HEADER),
		account
	);
}

export function bearerChallengeUrl(
	header: string | null | undefined,
	account?: string
): URL | null {
	if (!header || !isBearerChallenge(header)) return null;
	const parameters = new Map(
		[...header.matchAll(REGISTRY_AUTH.CHALLENGE_PARAMETER)].map(
			([, key, value]) => [key, value]
		)
	);
	const url = URL.parse(parameters.get(REGISTRY_AUTH.CHALLENGE_REALM) ?? '');
	if (!url) return null;
	for (const key of REGISTRY_AUTH.FORWARDED_CHALLENGE_PARAMETERS) {
		const value = parameters.get(key);
		if (value) url.searchParams.set(key, value);
	}
	if (account) url.searchParams.set(REGISTRY_AUTH.ACCOUNT_PARAMETER, account);
	return url;
}

function isBearerChallenge(header: string): boolean {
	const scheme = REGISTRY_AUTH.BEARER_SCHEME;
	return header.slice(0, scheme.length).toLowerCase() === scheme.toLowerCase();
}

function parsedJson(body: Buffer): unknown {
	try {
		return JSON.parse(body.toString());
	} catch {
		return null;
	}
}

export function bearerToken(response: OutboundResponse): string | null {
	if (response.status !== HttpStatus.OK) return null;
	const parsed = tokenResponseSchema.safeParse(parsedJson(response.body));
	if (!parsed.success) return null;
	return parsed.data.token ?? parsed.data.access_token ?? null;
}
