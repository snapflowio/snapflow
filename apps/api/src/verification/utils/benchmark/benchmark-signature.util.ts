/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createPublicKey, type KeyObject, verify } from 'node:crypto';
import { canonicalJson } from '../../../common/utils/canonical-json.util';
import type { BenchmarkMachineResult } from '../../../machine/dto/contract/benchmark-result.dto';

const SIGNATURE_ENCODING = 'base64';

function signedResultPayload({
	signature: _signature,
	...signed
}: BenchmarkMachineResult): Buffer {
	return Buffer.from(canonicalJson(signed), 'utf8');
}

function ed25519PublicKey(publicKeyPem: string): KeyObject | null {
	try {
		return createPublicKey(publicKeyPem);
	} catch {
		return null;
	}
}

export function verifyEd25519(
	publicKeyPem: string,
	message: Uint8Array,
	signature: Uint8Array
): boolean {
	const key = ed25519PublicKey(publicKeyPem);
	return key !== null && verify(null, message, key, signature);
}

export function verifySignedResult(
	result: BenchmarkMachineResult,
	publicKeyPem: string
): boolean {
	return verifyEd25519(
		publicKeyPem,
		signedResultPayload(result),
		Buffer.from(result.signature, SIGNATURE_ENCODING)
	);
}
