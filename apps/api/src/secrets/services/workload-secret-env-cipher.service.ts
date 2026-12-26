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
import { ENCRYPTED_RECORD_KIND } from '../../infra/encryption/constants/encryption.constants';
import type { EncryptionContext } from '../../infra/encryption/schemas/encryption.schema';
import { EnvelopeEncryptionService } from '../../infra/encryption/services/envelope-encryption.service';
import {
	openText,
	sealText,
} from '../../infra/encryption/utils/sealed-text.util';
import type { Workload } from '../../workload/entities/workload.entity';

const workloadSecretEnvSchema = z.record(z.string(), z.string());

type SealedWorkload = Pick<Workload, 'id' | 'organizationId'>;

@Injectable()
export class WorkloadSecretEnvCipher {
	constructor(private readonly encryption: EnvelopeEncryptionService) {}

	seal(
		workload: SealedWorkload,
		env: Readonly<Record<string, string>>
	): string | null {
		if (Object.keys(env).length === 0) return null;
		return sealText(this.encryption, JSON.stringify(env), context(workload));
	}

	open(
		workload: SealedWorkload,
		envelope: string | null
	): Record<string, string> {
		if (envelope === null) return {};
		return workloadSecretEnvSchema.parse(
			JSON.parse(openText(this.encryption, envelope, context(workload)))
		);
	}
}

function context(workload: SealedWorkload): EncryptionContext {
	return {
		recordKind: ENCRYPTED_RECORD_KIND.WORKLOAD_SECRET_ENV,
		organizationId: workload.organizationId,
		recordId: workload.id,
	};
}
