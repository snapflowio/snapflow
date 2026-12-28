/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import type { QueuedDeploymentKind } from '@snapflow/schemas/deployment/enums/deployment-kind.enum';
import { DeploymentStatus } from '@snapflow/schemas/deployment/enums/deployment-status.enum';
import { DeploymentTrigger } from '@snapflow/schemas/deployment/enums/deployment-trigger.enum';
import { ApiKeyBudgetService } from '../../billing/services/api-key-budget.service';
import {
	DEFAULT_DEPLOYMENT_DESCRIPTION,
	DEFAULT_DEPLOYMENT_TITLE,
	DEPLOYMENT_QUEUE_MAXIMUM_QUEUED,
} from '../constants/deployment.constants';
import { Deployment } from '../entities/deployment.entity';
import { DEPLOYMENT_ERRORS } from '../exceptions/deployment.exception';
import type { DeploymentOwner } from '../types/deployment-owner.types';
import { deploymentOwnerColumns } from '../utils/deployment-owner.util';
import { publishDeploymentWebhook } from '../utils/deployment-webhook.util';

export interface DeploymentOrigin {
	trigger: DeploymentTrigger;
	triggeredBy: string | null;
	apiKeyId?: string | null;
	sourceCommit?: string | null;
}

export interface DeploymentEnqueue {
	organizationId: string;
	kind: QueuedDeploymentKind;
	owner: DeploymentOwner;
	queueGroup: string;
	title?: string;
	description?: string;
	rollbackId?: string;
	machineId?: string | null;
	origin: DeploymentOrigin;
	freshVolumes?: boolean;
}

@Injectable()
export class DeploymentQueueService {
	constructor(private readonly budgets: ApiKeyBudgetService) {}

	async enqueue(
		manager: EntityManager,
		input: DeploymentEnqueue
	): Promise<Deployment> {
		await this.assertAccepted(manager, input);
		const deployment = manager.create(Deployment, {
			id: randomUUID(),
			organizationId: input.organizationId,
			kind: input.kind,
			ownerKind: input.owner.kind,
			...deploymentOwnerColumns(input.owner),
			queueGroup: input.queueGroup,
			...input.origin,
			title: input.title || DEFAULT_DEPLOYMENT_TITLE,
			description: input.description || DEFAULT_DEPLOYMENT_DESCRIPTION,
			status: DeploymentStatus.QUEUED,
			rollbackId: input.rollbackId ?? null,
			machineId: input.machineId ?? null,
			freshVolumes: input.freshVolumes ?? false,
		});
		await manager.flush();
		await publishDeploymentWebhook(manager, deployment);
		return deployment;
	}

	async assertAccepted(
		manager: EntityManager,
		{
			owner,
			queueGroup,
			origin,
		}: Pick<DeploymentEnqueue, 'owner' | 'queueGroup' | 'origin'>
	): Promise<void> {
		if (origin.trigger !== DeploymentTrigger.SYSTEM) {
			const queued = await manager.count(Deployment, {
				queueGroup,
				status: DeploymentStatus.QUEUED,
			});
			if (queued >= DEPLOYMENT_QUEUE_MAXIMUM_QUEUED) {
				throw DEPLOYMENT_ERRORS.queueFull();
			}
		}
		if (origin.apiKeyId) {
			await this.budgets.assertCanDeploy(manager, origin.apiKeyId, owner.id);
		}
	}
}
