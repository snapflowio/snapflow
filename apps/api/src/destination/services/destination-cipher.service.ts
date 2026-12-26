/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import * as z from 'zod';
import {
	ENCRYPTED_RECORD_KIND,
	type EncryptedRecordKind,
} from '../../infra/encryption/constants/encryption.constants';
import type { EncryptionContext } from '../../infra/encryption/schemas/encryption.schema';
import { EnvelopeEncryptionService } from '../../infra/encryption/services/envelope-encryption.service';
import {
	openText,
	sealText,
} from '../../infra/encryption/utils/sealed-text.util';
import type { Destination } from '../entities/destination.entity';
import { DESTINATION_ERRORS } from '../exceptions/destination.exception';
import type {
	DestinationConnection,
	DestinationCredentials,
} from '../types/destination.types';
import { ageKey } from '../utils/age-key.util';

const credentialsSchema = z.strictObject({
	accessKeyId: z.string(),
	secretAccessKey: z.string(),
});

@Injectable()
export class DestinationCipher {
	constructor(private readonly encryption: EnvelopeEncryptionService) {}

	sealCredentials(
		destination: Destination,
		{ accessKeyId, secretAccessKey }: DestinationCredentials
	): void {
		destination.encryptedCredentials = this.seal(
			destination,
			ENCRYPTED_RECORD_KIND.DESTINATION_CREDENTIALS,
			JSON.stringify({ accessKeyId, secretAccessKey })
		);
	}

	connection(destination: Destination): DestinationConnection {
		const credentials = openText(
			this.encryption,
			destination.encryptedCredentials,
			context(destination, ENCRYPTED_RECORD_KIND.DESTINATION_CREDENTIALS)
		);
		return {
			endpoint: destination.endpoint,
			region: destination.region,
			bucket: destination.bucket,
			...credentialsSchema.parse(JSON.parse(credentials)),
		};
	}

	async sealEncryptionKey(
		destination: Destination,
		identity: string | undefined
	): Promise<void> {
		const key = await ageKey(identity).catch((error: unknown) => {
			throw DESTINATION_ERRORS.encryptionKeyInvalid(error);
		});
		destination.encryptionRecipient = key.recipient;
		destination.encryptedEncryptionKey = this.seal(
			destination,
			ENCRYPTED_RECORD_KIND.DESTINATION_ENCRYPTION_KEY,
			key.identity
		);
	}

	encryptionKey(destination: Destination): string | null {
		return (
			openText(
				this.encryption,
				destination.encryptedEncryptionKey,
				context(destination, ENCRYPTED_RECORD_KIND.DESTINATION_ENCRYPTION_KEY)
			) || null
		);
	}

	sealFileKey(destination: Destination, fileKey: string): string {
		return this.seal(
			destination,
			ENCRYPTED_RECORD_KIND.DESTINATION_FILE_KEY,
			fileKey
		);
	}

	openFileKey(destination: Destination, sealedFileKey: string): string {
		return openText(
			this.encryption,
			sealedFileKey,
			context(destination, ENCRYPTED_RECORD_KIND.DESTINATION_FILE_KEY)
		);
	}

	private seal(
		destination: Destination,
		recordKind: EncryptedRecordKind,
		value: string
	): string {
		const sealed = sealText(
			this.encryption,
			value,
			context(destination, recordKind)
		);
		if (sealed === null) {
			throw new Error(`The ${recordKind} of a destination cannot be empty`);
		}
		return sealed;
	}
}

function context(
	{ id, organizationId }: Destination,
	recordKind: EncryptedRecordKind
): EncryptionContext {
	return { recordKind, organizationId, recordId: id };
}
