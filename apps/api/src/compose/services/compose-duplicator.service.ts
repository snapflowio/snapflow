/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { wrap } from '@mikro-orm/core';
import { Injectable, type OnModuleInit } from '@nestjs/common';
import { ServiceKind } from '@snapflow/schemas/service/enums/service-kind.enum';
import { ServiceSecretField } from '../../service/services/configuration/service-secret-cipher.service';
import { ServiceKindRegistry } from '../../service/services/service-kind.registry';
import type { ServiceDuplication } from '../../service/types/service-duplication.types';
import { Compose } from '../entities/compose.entity';

@Injectable()
export class ComposeDuplicator implements OnModuleInit {
	constructor(private readonly kinds: ServiceKindRegistry) {}

	onModuleInit(): void {
		this.kinds.registerDuplicator(ServiceKind.COMPOSE, (duplication) =>
			this.duplicate(duplication)
		);
	}

	private async duplicate({
		manager,
		source,
		copy,
		resealText,
	}: ServiceDuplication): Promise<void> {
		const compose = await manager.findOne(Compose, { service: source.id });
		if (!compose) return;
		manager.create(Compose, {
			...wrap(compose).toObject(),
			service: copy,
			preparationDeploymentId: null,
			preparationJobId: null,
			encryptedPrepared: null,
			encryptedComposeFile: resealText(
				ServiceSecretField.COMPOSE_FILE,
				compose.encryptedComposeFile
			),
			encryptedLastDeployed: resealText(
				ServiceSecretField.COMPOSE_NORMALIZED,
				compose.encryptedLastDeployed
			),
		});
	}
}
