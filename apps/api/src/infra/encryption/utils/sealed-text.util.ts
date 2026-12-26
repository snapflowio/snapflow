/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EncryptionContext } from '../schemas/encryption.schema';
import type { EnvelopeEncryptionService } from '../services/envelope-encryption.service';

const TEXT_ENCODING = 'utf8';

export function sealText(
	encryption: EnvelopeEncryptionService,
	value: string,
	context: EncryptionContext
): string | null {
	if (!value) return null;
	const plaintext = Buffer.from(value, TEXT_ENCODING);
	try {
		return encryption.encrypt(plaintext, context);
	} finally {
		plaintext.fill(0);
	}
}

export function sealRequiredText(
	encryption: EnvelopeEncryptionService,
	value: string,
	context: EncryptionContext
): string {
	const sealed = sealText(encryption, value, context);
	if (sealed === null) {
		throw new Error(`The ${context.recordKind} to encrypt cannot be empty`);
	}
	return sealed;
}

export function openText(
	encryption: EnvelopeEncryptionService,
	envelope: string | null,
	context: EncryptionContext
): string {
	if (envelope === null) return '';
	const plaintext = encryption.decrypt(envelope, context);
	try {
		return plaintext.toString(TEXT_ENCODING);
	} finally {
		plaintext.fill(0);
	}
}
