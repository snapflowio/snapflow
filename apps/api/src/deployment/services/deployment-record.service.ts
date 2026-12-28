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
import type { RecordedDeploymentKind } from '@snapflow/schemas/deployment/enums/deployment-kind.enum';
import {
	DeploymentStatus,
	type FinishedDeploymentStatus,
} from '@snapflow/schemas/deployment/enums/deployment-status.enum';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import {
	DEFAULT_DEPLOYMENT_DESCRIPTION,
	DEFAULT_DEPLOYMENT_TITLE,
} from '../constants/deployment.constants';
import { Deployment } from '../entities/deployment.entity';
import type { DeploymentOwner } from '../types/deployment-owner.types';
import { deploymentOwnerColumns } from '../utils/deployment-owner.util';
import { DeploymentTransitionService } from './deployment-transition.service';

export interface DeploymentRecordStart {
	organizationId: string;
	kind: RecordedDeploymentKind;
	owner: DeploymentOwner;
	title?: string;
	description?: string;
	machineId?: string | null;
}

@Injectable()
export class DeploymentRecordService {
	constructor(private readonly transitions: DeploymentTransitionService) {}

	async start(
		manager: EntityManager,
		input: DeploymentRecordStart
	): Promise<Deployment> {
		const deployment = manager.create(Deployment, {
			id: randomUUID(),
			organizationId: input.organizationId,
			kind: input.kind,
			ownerKind: input.owner.kind,
			...deploymentOwnerColumns(input.owner),
			title: input.title || DEFAULT_DEPLOYMENT_TITLE,
			description: input.description || DEFAULT_DEPLOYMENT_DESCRIPTION,
			status: DeploymentStatus.RUNNING,
			machineId: input.machineId ?? null,
			startedAt: await databaseNow(manager),
		});
		await manager.flush();
		return deployment;
	}

	finish(
		manager: EntityManager,
		deployment: Deployment,
		status: FinishedDeploymentStatus,
		errorMessage: string | null = null
	): Promise<void> {
		return this.transitions.finish(manager, deployment, status, errorMessage);
	}
}
