/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { z } from 'zod';
import { requiredVaultRequest, type VaultAccess } from './vault-client.util';

const TRANSIT_MOUNT = 'transit';
const ENCRYPT = 'encrypt';
const DECRYPT = 'decrypt';
const HMAC = 'hmac';
const FIRST_KEY_VERSION = 1;
const BASE64 = 'base64';
const UTF8 = 'utf8';
const CIPHERTEXT_PATTERN = /^vault:v\d+:.+$/;
const HMAC_PATTERN = new RegExp(`^vault:v${FIRST_KEY_VERSION}:.+$`);

const encryptResponseSchema = z.object({
	data: z.object({ ciphertext: z.string().regex(CIPHERTEXT_PATTERN) }),
});

const hmacResponseSchema = z.object({
	data: z.object({ hmac: z.string().regex(HMAC_PATTERN) }),
});

const batchDecryptResponseSchema = (count: number) =>
	z.object({
		data: z.object({
			batch_results: z
				.array(z.object({ plaintext: z.string().min(1) }))
				.length(count),
		}),
	});

const transitPath = (operation: string, key: string): string =>
	[TRANSIT_MOUNT, operation, key].join('/');

export async function transitEncrypt(
	access: VaultAccess,
	key: string,
	plaintext: string
): Promise<string> {
	const response = await requiredVaultRequest(
		access,
		transitPath(ENCRYPT, key),
		encryptResponseSchema,
		{ body: { plaintext: Buffer.from(plaintext, UTF8).toString(BASE64) } }
	);
	return response.data.ciphertext;
}

export async function transitStableHmac(
	access: VaultAccess,
	key: string,
	input: string
): Promise<string> {
	const response = await requiredVaultRequest(
		access,
		transitPath(HMAC, key),
		hmacResponseSchema,
		{
			body: {
				input: Buffer.from(input, UTF8).toString(BASE64),
				key_version: FIRST_KEY_VERSION,
			},
		}
	);
	return response.data.hmac;
}

export async function transitDecryptBatch(
	access: VaultAccess,
	key: string,
	ciphertexts: readonly string[]
): Promise<string[]> {
	if (ciphertexts.length === 0) return [];
	const response = await requiredVaultRequest(
		access,
		transitPath(DECRYPT, key),
		batchDecryptResponseSchema(ciphertexts.length),
		{ body: { batch_input: ciphertexts.map((ciphertext) => ({ ciphertext })) } }
	);
	return response.data.batch_results.map(({ plaintext }) =>
		Buffer.from(plaintext, BASE64).toString(UTF8)
	);
}
