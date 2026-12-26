/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { ServiceStatus } from '@snapflow/schemas/service/enums/service-status.enum';
import { WorkInterruptedError } from '../../../common/exceptions/work-interrupted.exception';
import {
	errorMessage,
	errorStack,
} from '../../../common/utils/error/error.util';
import { Deployment } from '../../../deployment/entities/deployment.entity';
import { DeploymentLogService } from '../../../deployment/services/deployment-log.service';
import {
	SERVICE_ROLLOUT_MAXIMUM_RECOVERIES,
	SERVICE_ROLLOUT_RECOVERY_BATCH_SIZE,
} from '../../constants/service.constants';
import { Service } from '../../entities/service.entity';
import type { ServiceRollout } from '../../entities/service-rollout.entity';
import { abandonedRolloutServiceIds } from '../../queries/service-rollout.query';
import {
	type RolloutProgress,
	ServiceRolloutService,
} from './service-rollout.service';
import { ServiceRolloutRecordService } from './service-rollout-record.service';

@Injectable()
export class ServiceRolloutRecoveryService {
	private readonly logger = new Logger(ServiceRolloutRecoveryService.name);
	private readonly recovering = new Set<string>();

	constructor(
		private readonly entityManager: EntityManager,
		private readonly rollouts: ServiceRolloutService,
		private readonly records: ServiceRolloutRecordService,
		private readonly logs: DeploymentLogService
	) {}

	async recoverAbandoned(): Promise<void> {
		const serviceIds = await abandonedRolloutServiceIds(
			this.entityManager.fork(),
			SERVICE_ROLLOUT_RECOVERY_BATCH_SIZE
		);
		for (const serviceId of serviceIds) {
			if (this.recovering.has(serviceId)) continue;
			this.recovering.add(serviceId);
			void this.recover(serviceId).finally(() =>
				this.recovering.delete(serviceId)
			);
		}
	}

	private async recover(serviceId: string): Promise<void> {
		try {
			const record = await this.records.find(serviceId);
			const service = await this.entityManager
				.fork()
				.findOne(Service, { id: serviceId });
			if (!record || !service) return;
			const { deploymentId } = record;
			const released = await this.rollouts.recover(service, {
				deploymentId,
				log: await this.logOf(record),
			});
			if (released === null || deploymentId) return;
			await this.entityManager.fork().nativeUpdate(
				Service,
				{ id: serviceId },
				{
					status: released ? ServiceStatus.DONE : ServiceStatus.ERROR,
				}
			);
		} catch (error) {
			if (error instanceof WorkInterruptedError) return;
			this.logger.error(
				`Could not recover the rollout of service ${serviceId}: ${errorMessage(error)}`,
				errorStack(error)
			);
		}
	}

	private async logOf({
		deploymentId,
		recoveries,
	}: ServiceRollout): Promise<RolloutProgress['log']> {
		const deployment =
			deploymentId &&
			recoveries < SERVICE_ROLLOUT_MAXIMUM_RECOVERIES &&
			(await this.entityManager
				.fork()
				.findOne(Deployment, { id: deploymentId }));
		if (deployment) return (lines) => this.logs.append(deployment, lines);
		return async (lines) => {
			for (const line of lines) this.logger.debug(line);
		};
	}
}
