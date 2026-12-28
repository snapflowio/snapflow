/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createHash, createHmac, pbkdf2Sync, randomBytes } from 'node:crypto';

const SCRAM = {
	MECHANISM: 'SCRAM-SHA-256',
	DIGEST: 'sha256',
	DIGEST_BYTES: 32,
	ITERATIONS: 4_096,
	SALT_BYTES: 16,
	ENCODING: 'base64',
	CLIENT_KEY: 'Client Key',
	SERVER_KEY: 'Server Key',
} as const;

export function scramVerifier(password: string): string {
	const salt = randomBytes(SCRAM.SALT_BYTES);
	const salted = pbkdf2Sync(
		password,
		salt,
		SCRAM.ITERATIONS,
		SCRAM.DIGEST_BYTES,
		SCRAM.DIGEST
	);
	const storedKey = createHash(SCRAM.DIGEST)
		.update(createHmac(SCRAM.DIGEST, salted).update(SCRAM.CLIENT_KEY).digest())
		.digest(SCRAM.ENCODING);
	const serverKey = createHmac(SCRAM.DIGEST, salted)
		.update(SCRAM.SERVER_KEY)
		.digest(SCRAM.ENCODING);
	return `${SCRAM.MECHANISM}$${SCRAM.ITERATIONS}:${salt.toString(SCRAM.ENCODING)}$${storedKey}:${serverKey}`;
}
