/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { QueryOrder, RequestContext } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { GitProviderType } from '@snapflow/schemas/git-provider/enums/git-provider-type.enum';
import { ApplicationService } from '../../application/services/application.service';
import { errorMessage } from '../../common/utils/error/error.util';
import { addMinutes } from '../../common/utils/time.util';
import type { GitProvider } from '../../git-provider/entities/git-provider.entity';
import { GitProviderService } from '../../git-provider/services/git-provider.service';
import { GitSourceKind } from '../../git-provider/types/git-checkout.types';
import { activeGitSource } from '../../git-source/utils/git-source.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { OrganizationService } from '../../organization/services/organization.service';
import { CLOSED_PULL_REQUEST_SWEEP } from '../constants/preview-deployment.constants';
import { PreviewDeployment } from '../entities/preview-deployment.entity';
import { PreviewRemovalService } from './preview-removal.service';
import { PullRequestPreviewService } from './pull-request-preview.service';
import { PullRequestStateService } from './pull-request-state.service';

@Injectable()
export class ClosedPullRequestService {
	private readonly logger = new Logger(ClosedPullRequestService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly applications: ApplicationService,
		private readonly providers: GitProviderService,
		private readonly pullRequests: PullRequestStateService,
		private readonly removals: PreviewRemovalService,
		private readonly previews: PullRequestPreviewService,
		private readonly organizations: OrganizationService
	) {}

	async sweep(): Promise<void> {
		const manager = this.entityManager.fork();
		const now = await databaseNow(manager);
		const due = await manager.find(
			PreviewDeployment,
			{
				checkedAt: {
					$lte: addMinutes(now, -CLOSED_PULL_REQUEST_SWEEP.intervalMinutes),
				},
			},
			{
				orderBy: { checkedAt: QueryOrder.ASC, id: QueryOrder.ASC },
				limit: CLOSED_PULL_REQUEST_SWEEP.batchSize,
			}
		);
		for (const preview of due) {
			await this.entityManager
				.fork()
				.nativeUpdate(
					PreviewDeployment,
					{ id: preview.id },
					{ checkedAt: now }
				);
			try {
				await RequestContext.create(this.entityManager, () =>
					this.reconcile(preview)
				);
			} catch (error) {
				this.logger.warn(
					`Could not check pull request ${preview.pullRequestNumber} of ${preview.repository}: ${errorMessage(error)}`
				);
			}
		}
	}

	private async reconcile(preview: PreviewDeployment): Promise<void> {
		const { organizationId, repository, pullRequestNumber } = preview;
		const provider = await this.provider(preview);
		const pullRequest =
			provider &&
			(await this.pullRequests.findOpen(
				provider,
				repository,
				pullRequestNumber
			));
		if (!provider || pullRequest?.id !== preview.pullRequestId) {
			await this.removals.removeForPullRequest(preview);
			return;
		}
		if (provider.id !== preview.gitProviderId) {
			await this.entityManager
				.fork()
				.nativeUpdate(
					PreviewDeployment,
					{ id: preview.id },
					{ gitProviderId: provider.id }
				);
		}
		if (pullRequest.commit === preview.commit) return;
		await this.organizations.assertActive(organizationId);
		await this.previews.handle(
			provider,
			pullRequest,
			provider.type === GitProviderType.GITHUB ? null : preview.serviceId
		);
	}

	private async provider({
		organizationId,
		serviceId,
		gitProviderId,
		repository,
	}: PreviewDeployment): Promise<GitProvider | null> {
		const { application } = await this.applications.findOne(
			organizationId,
			serviceId
		);
		const source = activeGitSource(application);
		const sourceProvider =
			source?.kind === GitSourceKind.PROVIDER &&
			source.repository.toLowerCase() === repository.toLowerCase()
				? await this.providers.findInOrganization(
						organizationId,
						source.providerId
					)
				: null;
		if (gitProviderId === null || sourceProvider?.id === gitProviderId) {
			return sourceProvider;
		}
		const recorded = await this.providers.findInOrganization(
			organizationId,
			gitProviderId
		);
		return sourceProvider?.type === recorded.type &&
			sourceProvider.url === recorded.url
			? sourceProvider
			: recorded;
	}
}
