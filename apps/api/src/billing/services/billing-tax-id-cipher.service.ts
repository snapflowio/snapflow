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
import type { BillingProfile } from '../entities/billing-profile.entity';

function context(organizationId: string): EncryptionContext {
	return {
		recordKind: ENCRYPTED_RECORD_KIND.BILLING_TAX_ID,
		organizationId,
		recordId: organizationId,
	};
}

@Injectable()
export class BillingTaxIdCipher {
	constructor(private readonly encryption: EnvelopeEncryptionService) {}

	seal(organizationId: string, taxId: string | null): string | null {
		return taxId === null
			? null
			: sealText(this.encryption, taxId, context(organizationId));
	}

	open(
		profile: Pick<BillingProfile, 'organizationId' | 'taxIdCiphertext'>
	): string | null {
		return profile.taxIdCiphertext === null
			? null
			: openText(
					this.encryption,
					profile.taxIdCiphertext,
					context(profile.organizationId)
				);
	}
}
