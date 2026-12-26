/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import type { ServiceSettingsDto } from '../../dto/service-settings.dto';
import type { Service } from '../../entities/service.entity';
import { ServiceService } from '../service.service';
import { ServiceEnvironmentNetworkService } from './service-environment-network.service';

const SETTING_FIELDS = [
	'description',
	'icon',
	'cpu',
	'cpuClass',
	'memoryGiB',
	'diskGiB',
	'args',
	'healthCheck',
	'restartPolicy',
	'stopGracePeriodSeconds',
	'shmSizeBytes',
	'ulimits',
	'placementOverride',
] as const satisfies readonly (keyof ServiceSettingsDto & keyof Service)[];

@Injectable()
export class ServiceSettingsService {
	constructor(
		private readonly services: ServiceService,
		private readonly network: ServiceEnvironmentNetworkService
	) {}

	async apply(
		manager: EntityManager,
		service: Service,
		settings: ServiceSettingsDto
	): Promise<void> {
		if (settings.name !== undefined && settings.name !== service.name) {
			await this.services.rename(manager, service, settings.name);
		}
		for (const field of SETTING_FIELDS) {
			if (settings[field] !== undefined) {
				Object.assign(service, { [field]: settings[field] });
			}
		}
		await this.services.applyDeployTarget(manager, service, {
			deployTarget: settings.deployTargetOverride,
			machineId: settings.machineId,
		});
		if (settings.detachFromEnvironmentNetwork !== undefined) {
			await this.network.setDetached(
				manager,
				service,
				settings.detachFromEnvironmentNetwork
			);
		}
	}
}
