/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { SignJWT } from 'jose';
import {
	EMAIL_DOMAIN,
	HELPER_DEFAULTS,
	JWT_DEFAULTS,
	MILLISECONDS_PER_SECOND,
	PASSWORD_ALPHABET,
	RANDOM_PORT_RANGE,
	USERNAME_SUFFIX_RANGE,
} from './template.constants';
import { TemplateError } from './template-error';
import { USERNAME_ADJECTIVES, USERNAME_NOUNS } from './words.constants';

function pick<T>(items: readonly T[]): T {
	const item = items[randomInt(items.length)];
	if (item === undefined)
		throw new TemplateError('Cannot pick from an empty list');
	return item;
}

export function generatePassword(
	length: number = HELPER_DEFAULTS.PASSWORD_LENGTH
): string {
	return Array.from({ length }, () => pick([...PASSWORD_ALPHABET])).join('');
}

export function generateBase64(
	bytes: number = HELPER_DEFAULTS.BASE64_BYTES
): string {
	return randomBytes(bytes).toString('base64');
}

export function generateHash(
	length: number = HELPER_DEFAULTS.HASH_LENGTH
): string {
	return randomBytes(Math.ceil(length / 2))
		.toString('hex')
		.slice(0, length);
}

export function generateHex(bytes: number): string {
	return randomBytes(bytes).toString('hex');
}

export function generateUuid(): string {
	return randomUUID();
}

export function generateRandomPort(): string {
	return String(
		randomInt(RANDOM_PORT_RANGE.MIN, RANDOM_PORT_RANGE.MAX_EXCLUSIVE)
	);
}

export function generateUsername(): string {
	return `${pick(USERNAME_ADJECTIVES)}${pick(USERNAME_NOUNS)}${randomInt(USERNAME_SUFFIX_RANGE.MIN, USERNAME_SUFFIX_RANGE.MAX_EXCLUSIVE)}`;
}

export function generateEmail(): string {
	return `${generateUsername()}@${EMAIL_DOMAIN}`;
}

function toEpochMilliseconds(date?: string): number {
	if (date === undefined) return Date.now();
	const milliseconds = new Date(date).getTime();
	if (Number.isNaN(milliseconds)) {
		throw new TemplateError(`Invalid timestamp date "${date}"`);
	}
	return milliseconds;
}

export function generateTimestampMilliseconds(date?: string): string {
	return String(toEpochMilliseconds(date));
}

export function generateTimestampSeconds(date?: string): string {
	return String(
		Math.round(toEpochMilliseconds(date) / MILLISECONDS_PER_SECOND)
	);
}

export async function signJwt(
	secret: string,
	payload: Record<string, unknown> = {}
): Promise<string> {
	const now = Math.floor(Date.now() / MILLISECONDS_PER_SECOND);
	const expiresAt = Math.floor(
		new Date(JWT_DEFAULTS.EXPIRES_AT).getTime() / MILLISECONDS_PER_SECOND
	);
	const { iss: issuer } = payload;
	return new SignJWT({ iat: now, exp: expiresAt, ...payload })
		.setIssuer(
			typeof issuer === 'string' && issuer ? issuer : JWT_DEFAULTS.ISSUER
		)
		.setProtectedHeader({ alg: JWT_DEFAULTS.ALGORITHM, typ: JWT_DEFAULTS.TYPE })
		.sign(new TextEncoder().encode(secret));
}
