/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import * as z from 'zod';
import { SIGNED_LINK_TOKEN } from '../constants/encryption.constants';
import { DeterministicHmacService } from './deterministic-hmac.service';

const envelopeSchema = z.object({
	purpose: z.string(),
	claims: z.unknown(),
	expiresAt: z.int(),
});

function encode(value: string): string {
	return Buffer.from(value, SIGNED_LINK_TOKEN.TEXT_ENCODING).toString(
		SIGNED_LINK_TOKEN.TOKEN_ENCODING
	);
}

function decode(value: string): string {
	return Buffer.from(value, SIGNED_LINK_TOKEN.TOKEN_ENCODING).toString(
		SIGNED_LINK_TOKEN.TEXT_ENCODING
	);
}

function sameSignature(left: string, right: string): boolean {
	const leftBytes = Buffer.from(left);
	const rightBytes = Buffer.from(right);
	return (
		leftBytes.length === rightBytes.length &&
		timingSafeEqual(leftBytes, rightBytes)
	);
}

@Injectable()
export class SignedLinkTokenService {
	constructor(private readonly hmac: DeterministicHmacService) {}

	sign(purpose: string, claims: unknown, expiresAt: Date): string {
		const payload = encode(
			JSON.stringify({ purpose, claims, expiresAt: expiresAt.getTime() })
		);
		return `${payload}${SIGNED_LINK_TOKEN.SEPARATOR}${this.hmac.derive(SIGNED_LINK_TOKEN.DOMAIN, payload)}`;
	}

	verify<Claims>(
		purpose: string,
		token: string,
		schema: z.ZodType<Claims>,
		now: Date
	): Claims | null {
		const separator = token.indexOf(SIGNED_LINK_TOKEN.SEPARATOR);
		if (separator < 0) return null;
		const payload = token.slice(0, separator);
		const signature = token.slice(separator + 1);
		const signed = this.hmac
			.deriveCandidates(SIGNED_LINK_TOKEN.DOMAIN, payload)
			.some((candidate) => sameSignature(candidate, signature));
		if (!signed) return null;
		const envelope = envelopeSchema.safeParse(JSON.parse(decode(payload)));
		if (
			!envelope.success ||
			envelope.data.purpose !== purpose ||
			envelope.data.expiresAt < now.getTime()
		) {
			return null;
		}
		const claims = schema.safeParse(envelope.data.claims);
		return claims.success ? claims.data : null;
	}
}
