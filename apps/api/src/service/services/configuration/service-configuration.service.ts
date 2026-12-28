/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import type { DeployTarget } from '@snapflow/schemas/environment/enums/deploy-target.enum';
import { ServiceConfigurationField } from '@snapflow/schemas/service/enums/service-configuration-field.enum';
import { ServiceKind } from '@snapflow/schemas/service/enums/service-kind.enum';
import type { ServiceChangesDto } from '../../dto/service-changes.dto';
import { Service } from '../../entities/service.entity';
import {
	type ServiceConfiguration,
	serviceConfigurationSchema,
} from '../../schemas/service-configuration.schema';
import type { ServiceRelease } from '../../schemas/service-release.schema';
import {
	configurationChanges,
	runtimeEntries,
	settingEntries,
} from '../../utils/service-configuration.util';
import { ServiceMountService } from '../data/service-mount.service';
import { ServicePlacementService } from '../relocation/service-placement.service';
import { ServiceService } from '../service.service';
import { ServiceKindRegistry } from '../service-kind.registry';
import { ServiceEnvResolver } from './service-env-resolver.service';
import {
	ServiceSecretCipher,
	ServiceSecretField,
} from './service-secret-cipher.service';

export interface DeployedPlacement {
	target: DeployTarget;
	machineId: string | null;
}

export interface DeployedVersion {
	versionId: string | null;
	configuration: ServiceConfiguration;
}

const PLACEMENT_FIELDS: ReadonlySet<string> = new Set([
	ServiceConfigurationField.DEPLOY_TARGET,
	ServiceConfigurationField.MACHINE_ID,
]);

function placementEntries({ target, machineId }: DeployedPlacement) {
	return settingEntries({
		[ServiceConfigurationField.DEPLOY_TARGET]: target,
		[ServiceConfigurationField.MACHINE_ID]: machineId,
	});
}

@Injectable()
export class ServiceConfigurationService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly services: ServiceService,
		private readonly kinds: ServiceKindRegistry,
		private readonly envResolver: ServiceEnvResolver,
		private readonly mounts: ServiceMountService,
		private readonly placements: ServicePlacementService,
		private readonly cipher: ServiceSecretCipher
	) {}

	async recordDeployed(
		service: Service,
		{
			versionId,
			configuration,
		}: Pick<ServiceRelease, 'versionId' | 'configuration'>,
		placement: DeployedPlacement
	): Promise<void> {
		const encryptedDeployedConfig = this.cipher.seal(
			service,
			ServiceSecretField.DEPLOYED_CONFIG,
			JSON.stringify([...configuration, ...placementEntries(placement)])
		);
		await this.entityManager
			.fork()
			.nativeUpdate(
				Service,
				{ id: service.id },
				{ encryptedDeployedConfig, deployedVersionId: versionId }
			);
	}

	async deployedVersion({ id }: Service): Promise<DeployedVersion> {
		const service = await this.entityManager
			.fork()
			.findOneOrFail(Service, { id });
		return {
			versionId: service.deployedVersionId,
			configuration: (this.deployed(service) ?? []).filter(
				({ field }) => !PLACEMENT_FIELDS.has(field)
			),
		};
	}

	async changes(
		organizationId: string,
		serviceId: string
	): Promise<ServiceChangesDto> {
		const service = await this.services.findOne(organizationId, serviceId);
		const deployed = this.deployed(service);
		if (!deployed) return { deployed: false, changes: [] };
		const [env, mounts, source, placement] = await Promise.all([
			this.envResolver.inspect(service),
			this.mounts.listForService(organizationId, service.id),
			this.kinds.source(service),
			this.placements.resolve(service),
		]);
		const comparable = placement.machineId
			? deployed
			: deployed.filter(
					({ field }) => field !== ServiceConfigurationField.MACHINE_ID
				);
		return {
			deployed: true,
			changes: configurationChanges(
				comparable,
				[
					...source,
					...runtimeEntries(service, env, mounts),
					...placementEntries(placement),
				],
				service.kind !== ServiceKind.COMPOSE
			),
		};
	}

	private deployed(service: Service): ServiceConfiguration | null {
		if (!service.encryptedDeployedConfig) return null;
		const deployed = serviceConfigurationSchema.safeParse(
			JSON.parse(
				this.cipher.open(
					service,
					ServiceSecretField.DEPLOYED_CONFIG,
					service.encryptedDeployedConfig
				)
			)
		);
		return deployed.success ? deployed.data : null;
	}
}
