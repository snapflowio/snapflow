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
	sealText,
} from '../../infra/encryption/utils/sealed-text.util';
import type { Rollback } from '../entities/rollback.entity';

@Injectable()
export class RollbackConfigCipher {
	constructor(private readonly encryption: EnvelopeEncryptionService) {}

	seal(rollback: Rollback, config: string): void {
		rollback.encryptedConfig = sealText(
			this.encryption,
			config,
			this.context(rollback)
		);
	}

	open(rollback: Rollback): string {
		return openText(
			this.encryption,
			rollback.encryptedConfig,
			this.context(rollback)
		);
	}

	private context(rollback: Rollback): EncryptionContext {
		return {
			recordKind: ENCRYPTED_RECORD_KIND.ROLLBACK_CONFIG,
			organizationId: rollback.organizationId,
			recordId: rollback.id,
		};
	}
}
