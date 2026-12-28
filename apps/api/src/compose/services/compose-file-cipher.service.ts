/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import {
	ServiceSecretCipher,
	ServiceSecretField,
} from '../../service/services/configuration/service-secret-cipher.service';
import type { ComposeRecord } from '../types/compose-project.types';

@Injectable()
export class ComposeFileCipher {
	constructor(private readonly cipher: ServiceSecretCipher) {}

	open({ service, compose }: ComposeRecord): string {
		return this.cipher.open(
			service,
			ServiceSecretField.COMPOSE_FILE,
			compose.encryptedComposeFile
		);
	}

	seal({ service, compose }: ComposeRecord, composeFile: string): void {
		compose.encryptedComposeFile = this.cipher.seal(
			service,
			ServiceSecretField.COMPOSE_FILE,
			composeFile
		);
	}
}
