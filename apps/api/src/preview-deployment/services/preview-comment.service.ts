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
import { errorMessage } from '../../common/utils/error/error.util';
import type { GitProvider } from '../../git-provider/entities/git-provider.entity';
import { GitProviderService } from '../../git-provider/services/git-provider.service';
import { GitPullRequestService } from '../../git-provider/services/git-pull-request.service';
import { RedisLockProvider } from '../../infra/redis/providers/redis-lock.provider';
import type { Service } from '../../service/entities/service.entity';
import { PREVIEW_BLOCKED_COMMENT_LOCK } from '../constants/preview-deployment.constants';
import { PreviewDeployment } from '../entities/preview-deployment.entity';
import { PreviewCommentStatus } from '../enums/preview-comment-status.enum';
import type { PullRequestEvent } from '../types/pull-request.types';
import {
	type BlockedOutcome,
	blockedComment,
	blockedCommentMarker,
	previewComment,
	previewCommentMarker,
} from '../utils/preview-comment.util';

@Injectable()
export class PreviewCommentService {
	private readonly logger = new Logger(PreviewCommentService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly providers: GitProviderService,
		private readonly pullRequests: GitPullRequestService,
		private readonly locks: RedisLockProvider
	) {}

	async show(
		preview: PreviewDeployment,
		service: Pick<Service, 'name'>,
		status: PreviewCommentStatus,
		url: string | null
	): Promise<void> {
		const { gitProviderId, organizationId, repository, pullRequestNumber } =
			preview;
		if (!gitProviderId) return;
		const provider = await this.providers.findInOrganization(
			organizationId,
			gitProviderId
		);
		const reference = { repository, number: pullRequestNumber };
		const body = previewComment(provider.type, {
			serviceId: preview.serviceId,
			name: service.name,
			status,
			url,
			updatedAt: new Date(),
		});
		const manager = this.entityManager.fork();
		const current = await manager.findOne(
			PreviewDeployment,
			{ id: preview.id },
			{ fields: ['pullRequestCommentId'] }
		);
		const commentId =
			current?.pullRequestCommentId ??
			preview.pullRequestCommentId ??
			(await this.pullRequests.findComment(
				provider,
				reference,
				previewCommentMarker(provider.type, preview.serviceId)
			));
		const updated =
			commentId !== null &&
			(await this.pullRequests.updateComment(
				provider,
				reference,
				commentId,
				body
			));
		if (!updated && status === PreviewCommentStatus.REMOVED) return;
		const pullRequestCommentId = updated
			? commentId
			: await this.pullRequests.createComment(provider, reference, body);
		if (pullRequestCommentId === current?.pullRequestCommentId) return;
		await manager.nativeUpdate(
			PreviewDeployment,
			{ id: preview.id },
			{ pullRequestCommentId }
		);
	}

	async explainBlocked(
		provider: GitProvider,
		event: PullRequestEvent,
		outcome: BlockedOutcome,
		permission: string | null
	): Promise<void> {
		try {
			const lease = await this.locks.acquire(
				`${PREVIEW_BLOCKED_COMMENT_LOCK.keyPrefix}${provider.id}-${event.id}`,
				PREVIEW_BLOCKED_COMMENT_LOCK.ttlSeconds,
				PREVIEW_BLOCKED_COMMENT_LOCK.waitMilliseconds
			);
			await this.locks.holding(lease, async () => {
				const reference = {
					repository: event.repository,
					number: event.number,
				};
				const existing = await this.pullRequests.findComment(
					provider,
					reference,
					blockedCommentMarker(provider.type)
				);
				if (existing) return;
				await this.pullRequests.createComment(
					provider,
					reference,
					blockedComment(provider.type, {
						outcome,
						author: event.author,
						permission,
					})
				);
			});
		} catch (error) {
			this.logger.warn(
				`Could not explain on pull request ${event.number} of ${event.repository} why it gets no preview: ${errorMessage(error)}`
			);
		}
	}
}
