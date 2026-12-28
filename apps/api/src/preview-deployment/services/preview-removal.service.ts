/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode, RequestContext } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import {
	AUDIT_ACTOR_TYPE,
	AUDIT_CREDENTIAL_TYPE,
} from '../../audit/constants/audit-principal.constants';
import { AuditService } from '../../audit/services/audit.service';
import { errorMessage } from '../../common/utils/error/error.util';
import { DeploymentRunService } from '../../deployment/services/deployment-run.service';
import { TransactionCommitHooks } from '../../infra/database/subscribers/transaction-commit-hooks.subscriber';
import { Service } from '../../service/entities/service.entity';
import { ServiceWorkloadService } from '../../service/services/runtime/service-workload.service';
import { WebhookEventType } from '../../webhook/enums/webhook-event-type.enum';
import { publishWebhook } from '../../webhook/utils/webhook-publish.util';
import { WorkloadLifecycleService } from '../../workload/services/lifecycle/workload-lifecycle.service';
import {
	PREVIEW_REMOVED_REASON,
	PREVIEW_WEBHOOK_AUDIT_ACTOR_ID,
} from '../constants/preview-deployment.constants';
import { PreviewDeployment } from '../entities/preview-deployment.entity';
import { PreviewCommentStatus } from '../enums/preview-comment-status.enum';
import { PREVIEW_DEPLOYMENT_ERRORS } from '../exceptions/preview-deployment.exception';
import { removedPreviewWorkloadIds } from '../queries/removed-preview-workload.query';
import {
	previewDeploymentOwner,
	previewWorkloadOwner,
} from '../utils/preview-owner.util';
import { previewWebhook } from '../utils/preview-webhook.util';
import { PreviewCommentService } from './preview-comment.service';

type RemovalAudit = (
	manager: EntityManager,
	preview: PreviewDeployment
) => void;

@Injectable()
export class PreviewRemovalService {
	private readonly logger = new Logger(PreviewRemovalService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly runs: DeploymentRunService,
		private readonly workloads: ServiceWorkloadService,
		private readonly lifecycle: WorkloadLifecycleService,
		private readonly comments: PreviewCommentService,
		private readonly commitHooks: TransactionCommitHooks,
		private readonly audit: AuditService
	) {}

	async remove(organizationId: string, previewId: string): Promise<void> {
		const preview = await this.entityManager
			.fork()
			.findOne(PreviewDeployment, { id: previewId, organizationId });
		if (!preview || !(await this.discard(preview))) {
			throw PREVIEW_DEPLOYMENT_ERRORS.notFound();
		}
	}

	async removeForPullRequest(preview: PreviewDeployment): Promise<boolean> {
		return this.discard(preview, (manager, { id, organizationId }) =>
			this.audit.stageCompletedLog(manager, {
				actorType: AUDIT_ACTOR_TYPE.SYSTEM,
				actorId: PREVIEW_WEBHOOK_AUDIT_ACTOR_ID,
				credentialType: AUDIT_CREDENTIAL_TYPE.SYSTEM,
				organizationId,
				action: AuditAction.DELETE,
				targetType: AuditTarget.PREVIEW_DEPLOYMENT,
				targetId: id,
				statusCode: HttpStatus.OK,
				metadata: { pullRequestNumber: preview.pullRequestNumber },
			})
		);
	}

	async discardForService(
		manager: EntityManager,
		service: Service
	): Promise<void> {
		const previews = await manager.find(PreviewDeployment, {
			serviceId: service.id,
		});
		await this.runs.discard(
			manager,
			previews.map(previewDeploymentOwner),
			PREVIEW_REMOVED_REASON
		);
		for (const preview of previews) {
			manager.remove(preview);
			await publishWebhook(
				manager,
				previewWebhook(WebhookEventType.PREVIEW_DEPLOYMENT_DELETED, preview)
			);
		}
		await manager.flush();
		this.commitHooks.runAfterCommit(manager, () => {
			for (const preview of previews) this.showRemoved(preview, service);
		});
	}

	async sweep(): Promise<void> {
		await RequestContext.create(this.entityManager, async () =>
			this.destroyWorkloads(
				await removedPreviewWorkloadIds(this.entityManager.fork())
			)
		);
	}

	private async discard(
		{ id, serviceId }: PreviewDeployment,
		audit?: RemovalAudit
	): Promise<boolean> {
		const removed = await this.entityManager
			.fork()
			.transactional(async (manager) => {
				const service = await manager.findOne(
					Service,
					{ id: serviceId },
					{ lockMode: LockMode.PESSIMISTIC_WRITE }
				);
				const preview = await manager.findOne(PreviewDeployment, { id });
				if (!service || !preview) return null;
				await this.runs.discard(
					manager,
					[previewDeploymentOwner(preview)],
					PREVIEW_REMOVED_REASON
				);
				await publishWebhook(
					manager,
					previewWebhook(WebhookEventType.PREVIEW_DEPLOYMENT_DELETED, preview)
				);
				audit?.(manager, preview);
				await manager.remove(preview).flush();
				return { preview, service };
			});
		if (!removed) return false;
		const live = await this.workloads.liveOf(previewWorkloadOwner({ id }));
		await this.destroyWorkloads(live.map((workload) => workload.id));
		this.showRemoved(removed.preview, removed.service);
		return true;
	}

	private async destroyWorkloads(ids: readonly string[]): Promise<void> {
		for (const workload of await this.workloads.byIds(ids)) {
			try {
				await this.lifecycle.destroy(workload);
			} catch (error) {
				this.logger.warn(
					`Workload ${workload.id} of a removed preview is destroyed on the next sweep: ${errorMessage(error)}`
				);
			}
		}
	}

	private showRemoved(preview: PreviewDeployment, service: Service): void {
		if (!preview.pullRequestCommentId) return;
		this.comments
			.show(preview, service, PreviewCommentStatus.REMOVED, null)
			.catch((error: unknown) =>
				this.logger.warn(
					`Could not mark the preview of pull request ${preview.pullRequestNumber} of ${preview.repository} as removed: ${errorMessage(error)}`
				)
			);
	}
}
