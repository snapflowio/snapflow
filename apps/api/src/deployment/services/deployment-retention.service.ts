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
import { Deployment } from '../entities/deployment.entity';
import { expiredDeploymentIds } from '../queries/deployment-retention.query';
import { excessRollbackIds } from '../queries/rollback.query';
import { DeploymentRemovalService } from './deployment-removal.service';
import { RollbackRemovalService } from './rollback-removal.service';

@Injectable()
export class DeploymentRetentionService {
	private readonly logger = new Logger(DeploymentRetentionService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly removal: DeploymentRemovalService,
		private readonly rollbacks: RollbackRemovalService
	) {}

	async prune(): Promise<void> {
		await this.pruneRollbacks();
		await this.pruneDeployments();
	}

	private async pruneRollbacks(): Promise<void> {
		const ids = await excessRollbackIds(this.entityManager.fork());
		if (ids.length === 0) return;
		await this.rollbacks.remove(this.entityManager.fork(), {
			id: { $in: ids },
		});
		this.logger.log(
			`Removed ${ids.length} rollbacks beyond the retained history`
		);
	}

	private async pruneDeployments(): Promise<void> {
		const ids = await expiredDeploymentIds(this.entityManager.fork());
		if (ids.length === 0) return;
		await this.entityManager.fork().transactional(async (manager) => {
			const deployments = await manager.find(Deployment, { id: { $in: ids } });
			await this.removal.remove(manager, deployments, { withRollbacks: false });
		});
		this.logger.log(
			`Removed ${ids.length} deployments beyond the retained history`
		);
	}
}
