/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createHash } from 'node:crypto';

const FINGERPRINT_PREFIX = 'SHA256:';
const FINGERPRINT_ALGORITHM = 'sha256';
const KEY_ENCODING = 'base64';
const BASE64_PADDING = /=+$/;
const ALGORITHM_LENGTH_BYTES = 4;

export function publicKeyText(algorithm: string, key: Buffer): string {
	return `${algorithm} ${key.toString(KEY_ENCODING)}`;
}

export function hostKeyText(key: Buffer): string {
	const algorithm = key.subarray(
		ALGORITHM_LENGTH_BYTES,
		ALGORITHM_LENGTH_BYTES + key.readUInt32BE(0)
	);
	return publicKeyText(algorithm.toString('ascii'), key);
}

export function keyFingerprint(publicKey: string): string {
	const [, encoded = ''] = publicKey.split(' ');
	const digest = createHash(FINGERPRINT_ALGORITHM)
		.update(Buffer.from(encoded, KEY_ENCODING))
		.digest(KEY_ENCODING)
		.replace(BASE64_PADDING, '');
	return `${FINGERPRINT_PREFIX}${digest}`;
}

export function keyAlgorithm(publicKey: string): string {
	const [algorithm = ''] = publicKey.split(' ');
	return algorithm;
}
