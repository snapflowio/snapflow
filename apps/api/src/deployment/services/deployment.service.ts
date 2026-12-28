/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode, QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import {
	DeploymentKind,
	QUEUED_DEPLOYMENT_KINDS,
} from '@snapflow/schemas/deployment/enums/deployment-kind.enum';
import {
	ACTIVE_DEPLOYMENT_STATUSES,
	DeploymentStatus,
	FINISHED_DEPLOYMENT_STATUSES,
} from '@snapflow/schemas/deployment/enums/deployment-status.enum';
import { AUTOMATIC_DEPLOYMENT_TRIGGERS } from '@snapflow/schemas/deployment/enums/deployment-trigger.enum';
import { CancelPreviousDeployments } from '@snapflow/schemas/service/enums/cancel-previous-deployments.enum';
import type { CursorPage } from '../../common/dto/cursor-page.dto';
import { findCursorPage } from '../../common/utils/pagination/cursor-page.util';
import { containsPattern } from '../../common/utils/pagination/like-pattern.util';
import { JobService } from '../../machine-job/services/job.service';
import { intersectIds } from '../../organization/utils/project-scope.util';
import { ServiceRollout } from '../../service/entities/service-rollout.entity';
import { serviceSummaries } from '../../service/queries/service-summary.query';
import {
	DEPLOYMENT_KILLED_REASON,
	DEPLOYMENT_QUEUE_LIST_LIMIT,
	DEPLOYMENT_SUPERSEDED_REASON,
} from '../constants/deployment.constants';
import type {
	DeploymentListEntry,
	ListDeploymentsQueryDto,
} from '../dto/deployment.dto';
import { Deployment } from '../entities/deployment.entity';
import { DEPLOYMENT_ERRORS } from '../exceptions/deployment.exception';
import { deploymentLocation } from '../queries/deployment-location.query';
import {
	namedServiceIds,
	runOwnerIdsOfServices,
	scopedServiceIds,
	servicesOfDeployments,
} from '../queries/deployment-service.query';
import type { DeploymentOwner } from '../types/deployment-owner.types';
import { deploymentOwnerColumns } from '../utils/deployment-owner.util';
import { DeploymentRemovalService } from './deployment-removal.service';
import { DeploymentTransitionService } from './deployment-transition.service';

const ACTIVE_STATUSES: ReadonlySet<DeploymentStatus> = new Set(
	ACTIVE_DEPLOYMENT_STATUSES
);

const SUPERSEDED_STATUSES = {
	[CancelPreviousDeployments.NONE]: [],
	[CancelPreviousDeployments.QUEUED]: [DeploymentStatus.QUEUED],
	[CancelPreviousDeployments.BUILDING]: ACTIVE_DEPLOYMENT_STATUSES,
} as const satisfies Record<
	CancelPreviousDeployments,
	readonly DeploymentStatus[]
>;

async function runsForServices(
	manager: EntityManager,
	serviceIds: readonly string[]
) {
	const owner = { $in: await runOwnerIdsOfServices(manager, serviceIds) };
	return {
		$or: [
			{ serviceId: { $in: [...serviceIds] } },
			{ previewDeploymentId: owner },
			{ serviceBackupId: owner },
			{ volumeArchiveId: owner },
			{ scheduleId: owner },
		],
	};
}

@Injectable()
export class DeploymentService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly transitions: DeploymentTransitionService,
		private readonly removal: DeploymentRemovalService,
		private readonly jobs: JobService
	) {}

	async list(
		organizationId: string,
		query: ListDeploymentsQueryDto,
		accessibleServiceIds: readonly string[] | null
	): Promise<CursorPage<DeploymentListEntry>> {
		const { serviceId, environmentId, projectId, kind, status } = query;
		const scoped =
			environmentId || projectId
				? await scopedServiceIds(this.entityManager, organizationId, {
						environmentId,
						projectId,
					})
				: null;
		const serviceFilter = intersectIds([
			scoped,
			accessibleServiceIds,
			serviceId ? [serviceId] : null,
		]);
		const page = await findCursorPage(this.entityManager, Deployment, {
			where: {
				organizationId,
				kind: kind ?? { $in: [...QUEUED_DEPLOYMENT_KINDS] },
				...(status ? { status } : {}),
				$and: [
					serviceId ? { previewDeploymentId: null } : {},
					serviceFilter
						? await runsForServices(this.entityManager, serviceFilter)
						: {},
					await this.matching(organizationId, query.q),
				],
			},
			orderBy: { createdAt: QueryOrder.DESC, id: QueryOrder.DESC },
			limit: query.limit,
			cursor: query.cursor,
		});
		return { ...page, items: await this.withServices(page.items) };
	}

	async queue(
		organizationId: string,
		accessibleServiceIds: readonly string[] | null
	): Promise<DeploymentListEntry[]> {
		const deployments = await this.entityManager.find(
			Deployment,
			{
				organizationId,
				queueGroup: { $ne: null },
				status: { $in: [...ACTIVE_DEPLOYMENT_STATUSES] },
				...(accessibleServiceIds
					? await runsForServices(this.entityManager, accessibleServiceIds)
					: {}),
			},
			{
				orderBy: { createdAt: QueryOrder.DESC, id: QueryOrder.DESC },
				limit: DEPLOYMENT_QUEUE_LIST_LIMIT,
			}
		);
		return this.withServices(deployments);
	}

	async isDeploying(serviceId: string): Promise<boolean> {
		const running = await this.entityManager.count(Deployment, {
			serviceId,
			queueGroup: serviceId,
			status: DeploymentStatus.RUNNING,
		});
		return running > 0;
	}

	listByOwner(owner: DeploymentOwner, limit: number): Promise<Deployment[]> {
		return this.entityManager.find(Deployment, deploymentOwnerColumns(owner), {
			orderBy: { createdAt: QueryOrder.DESC, id: QueryOrder.DESC },
			limit,
		});
	}

	activeForCommit(
		manager: EntityManager,
		owner: DeploymentOwner,
		sourceCommit: string
	): Promise<Deployment | null> {
		return manager.findOne(Deployment, {
			...deploymentOwnerColumns(owner),
			kind: DeploymentKind.DEPLOY,
			sourceCommit,
			status: { $in: [...ACTIVE_DEPLOYMENT_STATUSES] },
		});
	}

	private async withServices(
		deployments: readonly Deployment[]
	): Promise<DeploymentListEntry[]> {
		const serviceIds = await servicesOfDeployments(
			this.entityManager,
			deployments.map(({ id }) => id)
		);
		const owned = deployments.map((deployment) => ({
			deployment,
			serviceId: serviceIds.get(deployment.id),
		}));
		const services = await serviceSummaries(
			this.entityManager,
			owned.flatMap(({ serviceId }) => serviceId ?? [])
		);
		return owned.map(({ deployment, serviceId }) => ({
			deployment,
			service: (serviceId && services.get(serviceId)) || null,
		}));
	}

	async findOne(
		organizationId: string,
		deploymentId: string
	): Promise<DeploymentListEntry> {
		const deployment = await this.require(
			this.entityManager,
			organizationId,
			deploymentId
		);
		const location = await deploymentLocation(this.entityManager, deploymentId);
		const serviceId = location?.serviceId;
		const services = await serviceSummaries(
			this.entityManager,
			serviceId ? [serviceId] : []
		);
		return {
			deployment,
			service: (serviceId && services.get(serviceId)) || null,
		};
	}

	private async matching(organizationId: string, search: string | undefined) {
		const term = search?.trim();
		if (!term) return {};
		const pattern = containsPattern(term);
		const serviceIds = await namedServiceIds(
			this.entityManager,
			organizationId,
			pattern
		);
		const runs = await runsForServices(this.entityManager, serviceIds);
		return { $or: [{ title: { $ilike: pattern } }, ...runs.$or] };
	}

	cancel(organizationId: string, deploymentId: string): Promise<Deployment> {
		return this.entityManager.transactional(async (manager) => {
			const deployment = await this.lock(manager, organizationId, deploymentId);
			if (deployment.status !== DeploymentStatus.QUEUED) {
				throw DEPLOYMENT_ERRORS.notQueued();
			}
			await this.transitions.finish(
				manager,
				deployment,
				DeploymentStatus.CANCELLED
			);
			return deployment;
		});
	}

	kill(organizationId: string, deploymentId: string): Promise<Deployment> {
		return this.entityManager.transactional(async (manager) => {
			const deployment = await this.lock(manager, organizationId, deploymentId);
			if (deployment.status !== DeploymentStatus.RUNNING) {
				throw DEPLOYMENT_ERRORS.notRunning();
			}
			if (deployment.machineJobId) {
				await this.jobs.cancel(
					manager,
					deployment.machineJobId,
					DEPLOYMENT_KILLED_REASON
				);
			}
			await this.transitions.finish(
				manager,
				deployment,
				DeploymentStatus.ERROR,
				DEPLOYMENT_KILLED_REASON
			);
			return deployment;
		});
	}

	async supersede(
		manager: EntityManager,
		owner: DeploymentOwner,
		previous: CancelPreviousDeployments
	): Promise<void> {
		const superseded = await manager.find(
			Deployment,
			{
				...deploymentOwnerColumns(owner),
				kind: { $in: [DeploymentKind.DEPLOY, DeploymentKind.PREVIEW] },
				trigger: { $in: [...AUTOMATIC_DEPLOYMENT_TRIGGERS] },
				status: { $in: [...SUPERSEDED_STATUSES[previous]] },
			},
			{ lockMode: LockMode.PESSIMISTIC_PARTIAL_WRITE }
		);
		for (const deployment of superseded) {
			if (await this.isRollingOut(manager, deployment)) continue;
			if (deployment.machineJobId) {
				await this.jobs.cancel(
					manager,
					deployment.machineJobId,
					DEPLOYMENT_SUPERSEDED_REASON
				);
			}
			await this.transitions.finish(
				manager,
				deployment,
				DeploymentStatus.CANCELLED,
				DEPLOYMENT_SUPERSEDED_REASON
			);
		}
	}

	private async isRollingOut(
		manager: EntityManager,
		{ id, rolloutStartedAt }: Deployment
	): Promise<boolean> {
		if (rolloutStartedAt) return true;
		return (await manager.count(ServiceRollout, { deploymentId: id })) > 0;
	}

	remove(organizationId: string, deploymentId: string): Promise<void> {
		return this.entityManager.transactional(async (manager) => {
			const deployment = await this.lock(manager, organizationId, deploymentId);
			if (ACTIVE_STATUSES.has(deployment.status)) {
				throw DEPLOYMENT_ERRORS.stillActive();
			}
			await this.removal.remove(manager, [deployment], { withRollbacks: true });
		});
	}

	cleanQueue(organizationId: string, serviceId: string): Promise<void> {
		return this.entityManager.transactional(async (manager) => {
			const queued = await manager.find(
				Deployment,
				{
					organizationId,
					queueGroup: { $ne: null },
					...(await runsForServices(manager, [serviceId])),
					kind: { $ne: DeploymentKind.RELOCATE },
					status: DeploymentStatus.QUEUED,
				},
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			for (const deployment of queued) {
				await this.transitions.finish(
					manager,
					deployment,
					DeploymentStatus.CANCELLED
				);
			}
		});
	}

	clearService(organizationId: string, serviceId: string): Promise<void> {
		return this.entityManager.transactional(async (manager) => {
			const deployments = await manager.find(Deployment, {
				organizationId,
				serviceId,
				status: { $in: [...FINISHED_DEPLOYMENT_STATUSES] },
			});
			await this.removal.remove(manager, deployments, {
				withRollbacks: false,
			});
		});
	}

	private lock(
		manager: EntityManager,
		organizationId: string,
		deploymentId: string
	): Promise<Deployment> {
		return this.require(
			manager,
			organizationId,
			deploymentId,
			LockMode.PESSIMISTIC_WRITE
		);
	}

	private async require(
		manager: EntityManager,
		organizationId: string,
		deploymentId: string,
		lockMode?: LockMode
	): Promise<Deployment> {
		const deployment = await manager.findOne(
			Deployment,
			{ id: deploymentId, organizationId },
			lockMode ? { lockMode } : {}
		);
		if (!deployment) throw DEPLOYMENT_ERRORS.notFound();
		return deployment;
	}
}
