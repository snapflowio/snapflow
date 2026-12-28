/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, type OnModuleInit } from '@nestjs/common';
import { ComposeSourceType } from '@snapflow/schemas/compose/enums/compose-source-type.enum';
import { ServiceConfigurationField } from '@snapflow/schemas/service/enums/service-configuration-field.enum';
import { ServiceKind } from '@snapflow/schemas/service/enums/service-kind.enum';
import { GitSourceRegistry } from '../../git-source/services/git-source-registry.service';
import {
	gitSourceEntries,
	patchEntries,
} from '../../git-source/utils/git-source-configuration.util';
import type { Service } from '../../service/entities/service.entity';
import type { ServiceConfiguration } from '../../service/schemas/service-configuration.schema';
import { ServicePatchService } from '../../service/services/configuration/service-patch.service';
import { ServiceKindRegistry } from '../../service/services/service-kind.registry';
import type { OpenedServicePatch } from '../../service/types/service-patch.types';
import { settingEntries } from '../../service/utils/service-configuration.util';
import { COMPOSE_STORAGE } from '../constants/compose.constants';
import { Compose } from '../entities/compose.entity';
import type { ComposeRecord } from '../types/compose-project.types';
import { ComposeFileCipher } from './compose-file-cipher.service';
import { ComposeProjectStore } from './compose-project-store.service';

@Injectable()
export class ComposeSourceService implements OnModuleInit {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly kinds: ServiceKindRegistry,
		private readonly gitSources: GitSourceRegistry,
		private readonly patches: ServicePatchService,
		private readonly projects: ComposeProjectStore,
		private readonly files: ComposeFileCipher
	) {}

	onModuleInit(): void {
		this.gitSources.register(ServiceKind.COMPOSE, (manager, serviceId) =>
			manager.findOne(Compose, { service: serviceId })
		);
		this.kinds.registerSource(ServiceKind.COMPOSE, async (service) =>
			this.configuration(
				{
					service,
					compose: await this.entityManager.findOneOrFail(Compose, {
						service: service.id,
					}),
				},
				await this.patches.enabledForService(service.organizationId, service.id)
			)
		);
		this.kinds.registerVolumes(ServiceKind.COMPOSE, {
			directory: COMPOSE_STORAGE.NAMED,
			declared: (service) => this.declaredVolumes(service),
		});
	}

	private async declaredVolumes({ id }: Service): Promise<string[]> {
		const project = await this.projects.deployed(id);
		return Object.keys(project?.config.volumes ?? {});
	}

	configuration(
		record: ComposeRecord,
		patches: readonly OpenedServicePatch[]
	): ServiceConfiguration {
		const { compose } = record;
		const raw = compose.sourceType === ComposeSourceType.RAW;
		return [
			...settingEntries({
				[ServiceConfigurationField.SOURCE_TYPE]: compose.sourceType,
				[ServiceConfigurationField.COMPOSE_FILE]: raw
					? this.files.open(record)
					: null,
				[ServiceConfigurationField.COMPOSE_PATH]: raw
					? null
					: compose.composePath,
				[ServiceConfigurationField.CREATE_ENV_FILE]:
					compose.createEnvFile || null,
			}),
			...(raw ? [] : [...gitSourceEntries(compose), ...patchEntries(patches)]),
		];
	}
}
