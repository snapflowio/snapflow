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
import type { Environment } from '../entities/environment.entity';

type SealedEnvironment = Pick<Environment, 'id' | 'organizationId'>;

@Injectable()
export class EnvironmentEnvCipher {
	constructor(private readonly encryption: EnvelopeEncryptionService) {}

	seal(environment: Environment, env: string): void {
		environment.encryptedEnv = sealText(
			this.encryption,
			env,
			this.context(environment)
		);
	}

	open(environment: Environment): string {
		return openText(
			this.encryption,
			environment.encryptedEnv,
			this.context(environment)
		);
	}

	private context(environment: SealedEnvironment): EncryptionContext {
		return {
			recordKind: ENCRYPTED_RECORD_KIND.ENVIRONMENT_ENV,
			organizationId: environment.organizationId,
			recordId: environment.id,
		};
	}
}
