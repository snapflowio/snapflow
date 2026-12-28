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
import { DeploymentStatus } from '@snapflow/schemas/deployment/enums/deployment-status.enum';
import { Deployment } from '../entities/deployment.entity';
import type {
	DeploymentRunRecord,
	DeploymentStepContext,
} from '../types/deployment-handler.types';
import { deploymentStepHeader } from '../utils/deployment-log.util';
import { DeploymentLogService } from './deployment-log.service';

export type DeploymentRunSignals = Pick<
	DeploymentStepContext,
	'signal' | 'interruption'
>;

@Injectable()
export class DeploymentContextFactory {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly logs: DeploymentLogService
	) {}

	create(
		deployment: Deployment,
		{ signal, interruption }: DeploymentRunSignals
	): DeploymentStepContext {
		return {
			deployment,
			signal,
			interruption,
			log: (lines, stream) => this.logs.append(deployment, lines, stream),
			step: async (title, run) => {
				signal.throwIfAborted();
				await this.logs.append(deployment, [deploymentStepHeader(title)]);
				return run();
			},
			record: (fields) => this.record(deployment, fields),
		};
	}

	private async record(
		deployment: Deployment,
		fields: DeploymentRunRecord
	): Promise<void> {
		await this.entityManager.fork().transactional(async (manager) => {
			const current = await manager.findOneOrFail(Deployment, {
				id: deployment.id,
				status: DeploymentStatus.RUNNING,
				leaseOwner: deployment.leaseOwner,
			});
			manager.assign(current, fields);
		});
		Object.assign(deployment, fields);
	}
}
