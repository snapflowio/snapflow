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
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
	DeploymentStatus,
	type FinishedDeploymentStatus,
} from '@snapflow/schemas/deployment/enums/deployment-status.enum';
import { addSeconds } from '../../common/utils/time.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { DEPLOYMENT_LEASE_SECONDS } from '../constants/deployment.constants';
import { DeploymentEvents } from '../constants/deployment-events.constants';
import type { Deployment } from '../entities/deployment.entity';
import { DeploymentStatusChangedEvent } from '../events/deployment-status-changed.event';
import { publishDeploymentWebhook } from '../utils/deployment-webhook.util';

@Injectable()
export class DeploymentTransitionService {
	constructor(private readonly eventEmitter: EventEmitter2) {}

	async start(
		manager: EntityManager,
		deployment: Deployment,
		leaseOwner: string
	): Promise<void> {
		const now = await databaseNow(manager);
		deployment.status = DeploymentStatus.RUNNING;
		deployment.startedAt = now;
		this.lease(deployment, leaseOwner, now);
		await this.changed(manager, deployment);
	}

	async takeOver(
		manager: EntityManager,
		deployment: Deployment,
		leaseOwner: string
	): Promise<void> {
		this.lease(deployment, leaseOwner, await databaseNow(manager));
		await manager.flush();
	}

	async finish(
		manager: EntityManager,
		deployment: Deployment,
		status: FinishedDeploymentStatus,
		errorMessage: string | null = null
	): Promise<void> {
		const wasRunning = deployment.status === DeploymentStatus.RUNNING;
		deployment.status = status;
		deployment.finishedAt = await databaseNow(manager);
		deployment.errorMessage = errorMessage;
		deployment.leaseOwner = null;
		deployment.leaseExpiresAt = null;
		if (wasRunning) {
			await this.changed(manager, deployment);
			return;
		}
		await manager.flush();
		await publishDeploymentWebhook(manager, deployment);
	}

	private lease(deployment: Deployment, leaseOwner: string, now: Date): void {
		deployment.leaseOwner = leaseOwner;
		deployment.leaseExpiresAt = addSeconds(now, DEPLOYMENT_LEASE_SECONDS);
		deployment.attempts += 1;
	}

	private async changed(
		manager: EntityManager,
		deployment: Deployment
	): Promise<void> {
		await manager.flush();
		await publishDeploymentWebhook(manager, deployment);
		await this.eventEmitter.emitAsync(
			DeploymentEvents.STATUS_CHANGED,
			new DeploymentStatusChangedEvent(manager, deployment)
		);
	}
}
