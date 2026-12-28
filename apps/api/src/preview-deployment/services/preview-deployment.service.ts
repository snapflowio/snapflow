/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { LockMode, QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { HttpStatus, Injectable } from '@nestjs/common';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import { DeploymentKind } from '@snapflow/schemas/deployment/enums/deployment-kind.enum';
import { DeploymentStatus } from '@snapflow/schemas/deployment/enums/deployment-status.enum';
import { DeploymentTrigger } from '@snapflow/schemas/deployment/enums/deployment-trigger.enum';
import { Application } from '../../application/entities/application.entity';
import {
	type ApplicationRecord,
	ApplicationService,
} from '../../application/services/application.service';
import {
	AUDIT_ACTOR_TYPE,
	AUDIT_CREDENTIAL_TYPE,
} from '../../audit/constants/audit-principal.constants';
import { AuditService } from '../../audit/services/audit.service';
import { Deployment } from '../../deployment/entities/deployment.entity';
import { DeploymentService } from '../../deployment/services/deployment.service';
import {
	type DeploymentOrigin,
	DeploymentQueueService,
} from '../../deployment/services/deployment-queue.service';
import { Domain } from '../../domain/entities/domain.entity';
import type { GitProvider } from '../../git-provider/entities/git-provider.entity';
import { commitDescription } from '../../git-source/constants/git-source.constants';
import type { Service } from '../../service/entities/service.entity';
import { ServiceService } from '../../service/services/service.service';
import {
	buildAppName,
	stripAppNameSuffix,
} from '../../service/utils/naming/app-name.util';
import { WebhookEventType } from '../../webhook/enums/webhook-event-type.enum';
import { publishWebhook } from '../../webhook/utils/webhook-publish.util';
import {
	PREVIEW_APP_NAME_PREFIX,
	PREVIEW_DEPLOYMENT_TITLES,
	PREVIEW_WEBHOOK_AUDIT_ACTOR_ID,
} from '../constants/preview-deployment.constants';
import type { PreviewDetails } from '../dto/preview-deployment.dto';
import { PreviewDeployment } from '../entities/preview-deployment.entity';
import { PreviewOutcome } from '../enums/preview-outcome.enum';
import { PREVIEW_DEPLOYMENT_ERRORS } from '../exceptions/preview-deployment.exception';
import type {
	PreviewVerdict,
	PullRequestEvent,
} from '../types/pull-request.types';
import { previewDeploymentOwner } from '../utils/preview-owner.util';
import { previewSource } from '../utils/preview-source.util';
import { previewWebhook } from '../utils/preview-webhook.util';
import { PreviewRoutingService } from './preview-routing.service';

@Injectable()
export class PreviewDeploymentService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly applications: ApplicationService,
		private readonly services: ServiceService,
		private readonly deployments: DeploymentService,
		private readonly queue: DeploymentQueueService,
		private readonly routing: PreviewRoutingService,
		private readonly audit: AuditService
	) {}

	async listForApplication(
		organizationId: string,
		applicationId: string
	): Promise<PreviewDetails[]> {
		const { service } = await this.applications.findOne(
			organizationId,
			applicationId
		);
		return this.details(
			await this.entityManager.find(
				PreviewDeployment,
				{ serviceId: service.id },
				{ orderBy: { createdAt: QueryOrder.DESC, id: QueryOrder.DESC } }
			)
		);
	}

	async findOne(
		organizationId: string,
		previewId: string
	): Promise<PreviewDetails> {
		const [details] = await this.details([
			await this.require(this.entityManager, organizationId, previewId),
		]);
		return details;
	}

	forPullRequest(
		serviceId: string,
		pullRequestId: string
	): Promise<PreviewDeployment | null> {
		return this.entityManager
			.fork()
			.findOne(PreviewDeployment, { serviceId, pullRequestId });
	}

	redeploy(
		organizationId: string,
		previewId: string,
		origin: DeploymentOrigin
	): Promise<Deployment> {
		return this.deployAgain(
			organizationId,
			previewId,
			PREVIEW_DEPLOYMENT_TITLES.redeploy,
			origin,
			previewSource
		);
	}

	recover(organizationId: string, previewId: string): Promise<Deployment> {
		return this.deployAgain(
			organizationId,
			previewId,
			PREVIEW_DEPLOYMENT_TITLES.recover,
			{ trigger: DeploymentTrigger.SYSTEM, triggeredBy: null }
		);
	}

	private deployAgain(
		organizationId: string,
		previewId: string,
		title: (preview: PreviewDeployment) => string,
		origin: DeploymentOrigin,
		assertDeployable?: (
			application: Application,
			preview: PreviewDeployment
		) => void
	): Promise<Deployment> {
		return this.entityManager.transactional(async (manager) => {
			const { serviceId } = await this.require(
				manager,
				organizationId,
				previewId
			);
			const { application } = await this.lock(
				manager,
				organizationId,
				serviceId
			);
			const preview = await this.require(manager, organizationId, previewId);
			assertDeployable?.(application, preview);
			return this.enqueue(manager, preview, title(preview), origin);
		});
	}

	deploy(
		{ id: gitProviderId, organizationId }: GitProvider,
		known: PreviewDeployment | null,
		applicationId: string,
		event: PullRequestEvent
	): Promise<PreviewVerdict> {
		return this.entityManager.fork().transactional(async (manager) => {
			const { service, application } = await this.lock(
				manager,
				organizationId,
				applicationId
			);
			const existing = await manager.findOne(PreviewDeployment, {
				serviceId: service.id,
				pullRequestId: event.id,
			});
			if (
				!application.isPreviewDeploymentsActive ||
				(known && existing?.id !== known.id)
			) {
				return unchanged(existing);
			}
			if (!existing) {
				const count = await manager.count(PreviewDeployment, {
					serviceId: service.id,
				});
				if (count >= application.previewLimit) {
					return {
						previewDeploymentId: null,
						deploymentId: null,
						outcome: PreviewOutcome.LIMIT_REACHED,
					};
				}
			} else if (existing.commit === event.commit) {
				return unchanged(existing);
			} else {
				await this.deployments.supersede(
					manager,
					previewDeploymentOwner(existing),
					application.cancelPreviousDeployments
				);
				manager.assign(existing, {
					gitProviderId,
					...pullRequestFields(event),
				});
				await manager.flush();
			}
			const preview =
				existing ??
				(await this.create(manager, service, application, {
					gitProviderId,
					event,
				}));
			const deployment = await this.enqueue(
				manager,
				preview,
				PREVIEW_DEPLOYMENT_TITLES.deploy(preview),
				{ trigger: DeploymentTrigger.GIT_PROVIDER, triggeredBy: event.sender }
			);
			this.audit.stageCompletedLog(manager, {
				actorType: AUDIT_ACTOR_TYPE.SYSTEM,
				actorId: PREVIEW_WEBHOOK_AUDIT_ACTOR_ID,
				credentialType: AUDIT_CREDENTIAL_TYPE.SYSTEM,
				organizationId,
				action: existing ? AuditAction.DEPLOY : AuditAction.CREATE,
				targetType: AuditTarget.PREVIEW_DEPLOYMENT,
				targetId: preview.id,
				statusCode: HttpStatus.OK,
				metadata: {
					deploymentId: deployment.id,
					pullRequestNumber: event.number,
				},
			});
			return {
				previewDeploymentId: preview.id,
				deploymentId: deployment.id,
				outcome: PreviewOutcome.DEPLOYED,
			};
		});
	}

	async track(
		{ id: gitProviderId }: GitProvider,
		{ id }: PreviewDeployment,
		event: PullRequestEvent
	): Promise<void> {
		await this.entityManager
			.fork()
			.nativeUpdate(
				PreviewDeployment,
				{ id },
				{ gitProviderId, ...pullRequestFields(event) }
			);
	}

	async assertHeld(
		manager: EntityManager,
		{ id, previewDeploymentId }: Pick<Deployment, 'id' | 'previewDeploymentId'>
	): Promise<PreviewDeployment> {
		const preview = await manager.findOne(
			PreviewDeployment,
			{ id: previewDeploymentId },
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		const running = await manager.count(Deployment, {
			id,
			status: DeploymentStatus.RUNNING,
		});
		if (!preview || running === 0) throw PREVIEW_DEPLOYMENT_ERRORS.removed();
		return preview;
	}

	async isLatest({
		id,
		previewDeploymentId,
	}: Pick<Deployment, 'id' | 'previewDeploymentId'>): Promise<boolean> {
		const latest = await this.entityManager.fork().findOne(
			Deployment,
			{ previewDeploymentId },
			{
				fields: ['id'],
				orderBy: { createdAt: QueryOrder.DESC, id: QueryOrder.DESC },
			}
		);
		return latest?.id === id;
	}

	private async lock(
		manager: EntityManager,
		organizationId: string,
		applicationId: string
	): Promise<ApplicationRecord> {
		const service = await this.services.require(
			manager,
			organizationId,
			applicationId,
			LockMode.PESSIMISTIC_WRITE
		);
		const application = await manager.findOneOrFail(
			Application,
			{ service: service.id },
			{ refresh: true }
		);
		return { service, application };
	}

	private async create(
		manager: EntityManager,
		service: Service,
		application: Application,
		{ gitProviderId, event }: { gitProviderId: string; event: PullRequestEvent }
	): Promise<PreviewDeployment> {
		const preview = manager.create(PreviewDeployment, {
			id: randomUUID(),
			organizationId: service.organizationId,
			serviceId: service.id,
			gitProviderId,
			appName: buildAppName(
				`${PREVIEW_APP_NAME_PREFIX}${event.number}-${stripAppNameSuffix(service.appName)}`
			),
			pullRequestId: event.id,
			pullRequestNumber: event.number,
			pullRequestUrl: event.url,
			pullRequestAuthor: event.author,
			...pullRequestFields(event),
		});
		await manager.flush();
		await this.routing.createDomain(manager, preview, application);
		await publishWebhook(
			manager,
			previewWebhook(WebhookEventType.PREVIEW_DEPLOYMENT_CREATED, preview)
		);
		return preview;
	}

	private enqueue(
		manager: EntityManager,
		preview: PreviewDeployment,
		title: string,
		origin: DeploymentOrigin
	): Promise<Deployment> {
		return this.queue.enqueue(manager, {
			organizationId: preview.organizationId,
			kind: DeploymentKind.PREVIEW,
			owner: previewDeploymentOwner(preview),
			queueGroup: preview.id,
			title,
			description: commitDescription(preview.commit),
			origin,
		});
	}

	private async details(
		previews: readonly PreviewDeployment[]
	): Promise<PreviewDetails[]> {
		const owned = {
			previewDeploymentId: { $in: previews.map(({ id }) => id) },
		};
		const domains = await this.entityManager.find(Domain, owned);
		const deployments = await this.entityManager.find(Deployment, owned, {
			orderBy: { createdAt: QueryOrder.DESC, id: QueryOrder.DESC },
		});
		return previews.map((preview) => ({
			preview,
			domain:
				domains.find(
					({ previewDeploymentId }) => previewDeploymentId === preview.id
				) ?? null,
			deployments: deployments.filter(
				({ previewDeploymentId }) => previewDeploymentId === preview.id
			),
		}));
	}

	private async require(
		manager: EntityManager,
		organizationId: string,
		previewId: string
	): Promise<PreviewDeployment> {
		const preview = await manager.findOne(
			PreviewDeployment,
			{ id: previewId, organizationId },
			{ refresh: true }
		);
		if (!preview) throw PREVIEW_DEPLOYMENT_ERRORS.notFound();
		return preview;
	}
}

function pullRequestFields({
	repository,
	branch,
	commit,
	title,
}: PullRequestEvent) {
	return { repository, branch, commit, pullRequestTitle: title };
}

function unchanged(preview: PreviewDeployment | null): PreviewVerdict {
	return {
		previewDeploymentId: preview?.id ?? null,
		deploymentId: null,
		outcome: PreviewOutcome.UNCHANGED,
	};
}
