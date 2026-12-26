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
import { Application } from '../entities/application.entity';

@Injectable()
export class ApplicationDuplicator implements OnModuleInit {
	constructor(private readonly kinds: ServiceKindRegistry) {}

	onModuleInit(): void {
		this.kinds.registerDuplicator(ServiceKind.APPLICATION, (duplication) =>
			this.duplicate(duplication)
		);
	}

	private async duplicate({
		manager,
		source,
		copy,
		rename,
		reseal,
		resealText,
	}: ServiceDuplication): Promise<void> {
		const application = await manager.findOne(Application, {
			service: source.id,
		});
		if (!application) return;
		manager.create(Application, {
			...wrap(application).toObject(),
			service: copy,
			lastSourceRevision: null,
			dockerfileContent: rename(application.dockerfileContent),
			encryptedRegistryPassword: reseal(
				ServiceSecretField.REGISTRY_PASSWORD,
				application.encryptedRegistryPassword
			),
			encryptedBuildArgs: resealText(
				ServiceSecretField.BUILD_ARGS,
				application.encryptedBuildArgs
			),
			encryptedBuildSecrets: resealText(
				ServiceSecretField.BUILD_SECRETS,
				application.encryptedBuildSecrets
			),
			encryptedPreviewEnv: resealText(
				ServiceSecretField.PREVIEW_ENV,
				application.encryptedPreviewEnv
			),
			encryptedPreviewBuildArgs: resealText(
				ServiceSecretField.PREVIEW_BUILD_ARGS,
				application.encryptedPreviewBuildArgs
			),
			encryptedPreviewBuildSecrets: resealText(
				ServiceSecretField.PREVIEW_BUILD_SECRETS,
				application.encryptedPreviewBuildSecrets
			),
		});
	}
}
