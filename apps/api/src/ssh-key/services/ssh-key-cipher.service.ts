/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { ENCRYPTED_RECORD_KIND } from '../../infra/encryption/constants/encryption.constants';
import type { EncryptionContext } from '../../infra/encryption/schemas/encryption.schema';
import { EnvelopeEncryptionService } from '../../infra/encryption/services/envelope-encryption.service';
import {
	openText,
	sealRequiredText,
} from '../../infra/encryption/utils/sealed-text.util';
import type { SshKey } from '../entities/ssh-key.entity';

type SshKeyIdentity = Pick<SshKey, 'id' | 'organizationId'>;

@Injectable()
export class SshKeyCipher {
	constructor(private readonly encryption: EnvelopeEncryptionService) {}

	seal(key: SshKeyIdentity, privateKey: string): string {
		return sealRequiredText(this.encryption, privateKey, context(key));
	}

	open(key: SshKey): string {
		return openText(this.encryption, key.encryptedPrivateKey, context(key));
	}
}

function context({ id, organizationId }: SshKeyIdentity): EncryptionContext {
	return {
		recordKind: ENCRYPTED_RECORD_KIND.SSH_PRIVATE_KEY,
		organizationId,
		recordId: id,
	};
}
