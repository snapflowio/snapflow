/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import {
	ConflictException,
	Injectable,
	UnprocessableEntityException,
} from '@nestjs/common';
import { apiError } from '../../../common/utils/error/api-error.util';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import {
	clearEnvironment,
	MachineWorkloadSecretDeliveryService,
} from '../../../secrets/services/machine-workload-secret-delivery.service';
import { Workload } from '../../../workload/entities/workload.entity';
import { WorkloadPlacement } from '../../../workload/entities/workload-placement.entity';
import { WorkloadLifecycle } from '../../../workload/enums/workload-lifecycle.enum';
import type { WorkloadSecrets } from '../../dto/contract/workload-secrets.dto';
import type { MachineWorkloadSecretsQueryDto } from '../../dto/machine-workload-control.dto';
import type { MachineSession } from '../../entities/machine-session.entity';
import { MachineApiErrorCode } from '../../enums/machine-api-error-code.enum';
import { MachineSessionService } from '../connection/machine-session.service';

const SECRET_DELIVERY_FAILURE_MESSAGE =
	'A required platform secret could not be delivered. Retry later; the workload stays stopped until it is delivered.';

@Injectable()
export class MachineWorkloadSecretsService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly machineSessions: MachineSessionService,
		private readonly secretDelivery: MachineWorkloadSecretDeliveryService
	) {}

	async deliver(
		machineId: string,
		session: MachineSession,
		workloadId: string,
		query: MachineWorkloadSecretsQueryDto
	): Promise<WorkloadSecrets> {
		const delivery = await this.entityManager.transactional(async (manager) => {
			const observedAt = await databaseNow(manager);
			await this.machineSessions.assertCurrent(
				manager,
				machineId,
				session.id,
				observedAt
			);
			const placement = await manager.findOne(WorkloadPlacement, {
				workloadId: workloadId,
				machineId,
				releasedAt: null,
			});
			const workload = placement
				? await manager.findOne(Workload, { id: workloadId })
				: null;
			if (
				!placement ||
				!workload ||
				placement.assignmentGeneration !== query.assignmentGeneration
			) {
				throw new ConflictException(
					apiError(
						MachineApiErrorCode.ASSIGNMENT_STALE,
						'The workload is no longer assigned to this machine. Refresh the desired state and stop the workload.'
					)
				);
			}
			if (workload.specGeneration !== query.specGeneration) {
				throw new ConflictException(
					apiError(
						MachineApiErrorCode.ASSIGNMENT_STALE,
						`Spec generation ${query.specGeneration} is outdated. Refresh the desired state and use the current spec.`
					)
				);
			}
			if (
				workload.runtimeLifecycle === null ||
				workload.runtimeLifecycle === WorkloadLifecycle.DESTROYED
			) {
				throw new ConflictException(
					apiError(
						MachineApiErrorCode.ASSIGNMENT_STALE,
						'The workload should not be running. Refresh the desired state and stop the workload.'
					)
				);
			}
			return this.secretDelivery.deliverEnvironment(manager, {
				workload,
				placement,
				machineSessionId: session.id,
				specGeneration: workload.specGeneration,
			});
		});
		if (!delivery.delivered) {
			throw new UnprocessableEntityException(
				apiError(
					MachineApiErrorCode.SECRET_DELIVERY_FAILED,
					SECRET_DELIVERY_FAILURE_MESSAGE
				)
			);
		}
		const { environment, managed } = delivery;
		try {
			return {
				workloadId,
				assignmentGeneration: query.assignmentGeneration,
				specGeneration: query.specGeneration,
				env: { ...environment },
				managed,
			};
		} finally {
			clearEnvironment(environment);
		}
	}
}
