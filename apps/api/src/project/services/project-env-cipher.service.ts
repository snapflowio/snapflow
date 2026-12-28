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
import type { Project } from '../entities/project.entity';

@Injectable()
export class ProjectEnvCipher {
	constructor(private readonly encryption: EnvelopeEncryptionService) {}

	seal(project: Project, env: string): void {
		project.encryptedEnv = sealText(
			this.encryption,
			env,
			this.context(project)
		);
	}

	open(project: Project): string {
		return openText(
			this.encryption,
			project.encryptedEnv,
			this.context(project)
		);
	}

	private context(project: Project): EncryptionContext {
		return {
			recordKind: ENCRYPTED_RECORD_KIND.PROJECT_ENV,
			organizationId: project.organizationId,
			recordId: project.id,
		};
	}
}
