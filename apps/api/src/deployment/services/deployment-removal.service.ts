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
import { LogSourceKind } from '@snapflow/schemas/log/enums/log-source-kind.enum';
import { LogDeletionService } from '../../log/services/log-deletion.service';
import type { Deployment } from '../entities/deployment.entity';
import { RollbackRemovalService } from './rollback-removal.service';

export interface DeploymentRemovalOptions {
	withRollbacks: boolean;
}

@Injectable()
export class DeploymentRemovalService {
	constructor(
		private readonly logs: LogDeletionService,
		private readonly rollbacks: RollbackRemovalService
	) {}

	async remove(
		manager: EntityManager,
		deployments: readonly Deployment[],
		{ withRollbacks }: DeploymentRemovalOptions
	): Promise<void> {
		if (deployments.length === 0) return;
		const ids = deployments.map(({ id }) => id);
		if (withRollbacks) {
			await this.rollbacks.remove(manager, { deploymentId: { $in: ids } });
		}
		await this.logs.deleteSources(manager, LogSourceKind.DEPLOYMENT, ids);
		manager.remove([...deployments]);
		await manager.flush();
	}
}
