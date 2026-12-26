/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { DeployWebhookIgnoredReason } from '@snapflow/schemas/deployment/enums/deploy-webhook-ignored-reason.enum';
import { Application } from '../../application/entities/application.entity';
import type { GitProvider } from '../../git-provider/entities/git-provider.entity';
import { GitProviderService } from '../../git-provider/services/git-provider.service';
import { GitPullRequestService } from '../../git-provider/services/git-pull-request.service';
import { GitSourceKind } from '../../git-provider/types/git-checkout.types';
import {
	activeGitSource,
	activeProviderType,
} from '../../git-source/utils/git-source.util';
import { OrganizationService } from '../../organization/services/organization.service';
import { PREVIEW_OUTCOME_MESSAGES } from '../../preview-deployment/constants/preview-deployment.constants';
import { PreviewOutcome } from '../../preview-deployment/enums/preview-outcome.enum';
import { PullRequestAction } from '../../preview-deployment/enums/pull-request-action.enum';
import { PullRequestPreviewService } from '../../preview-deployment/services/pull-request-preview.service';
import type { PreviewResult } from '../../preview-deployment/types/pull-request.types';
import { providerPullRequestEvent } from '../../preview-deployment/utils/pull-request-event.util';
import type { Service } from '../../service/entities/service.entity';
import { CHANGED_PREVIEW_OUTCOMES } from '../constants/auto-deploy.constants';
import type { DeployWebhookResultDto } from '../dto/auto-deploy.dto';
import type { PullRequestHook } from '../types/deploy-event.types';
import { ignoredDeploy } from '../utils/deploy-decision.util';
import { GithubWebhookDeliveryService } from './github-webhook-delivery.service';

interface PreviewTarget {
	provider: GitProvider;
	repository: string;
}

const PREVIEWS_SUBJECT = 'previews';

@Injectable()
export class PullRequestWebhookService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly organizations: OrganizationService,
		private readonly providers: GitProviderService,
		private readonly pullRequests: GitPullRequestService,
		private readonly previews: PullRequestPreviewService,
		private readonly deliveries: GithubWebhookDeliveryService
	) {}

	async receive(
		service: Service,
		hook: PullRequestHook,
		delivery: string
	): Promise<DeployWebhookResultDto> {
		const { action } = hook;
		if (action === null) {
			return ignoredDeploy(DeployWebhookIgnoredReason.UNSUPPORTED_EVENT);
		}
		const target = await this.target(service, hook);
		if (typeof target === 'string') return ignoredDeploy(target);
		if (action !== PullRequestAction.CLOSED) {
			await this.organizations.assertActive(service.organizationId);
		}
		const results = await this.deliveries.once(
			delivery,
			`${PREVIEWS_SUBJECT}:${service.id}`,
			() => this.apply(service, { ...hook, action }, target),
			(handled) =>
				handled.some(({ outcome }) => CHANGED_PREVIEW_OUTCOMES.has(outcome))
		);
		if (!results) {
			return ignoredDeploy(DeployWebhookIgnoredReason.ALREADY_HANDLED);
		}
		const [result] = results;
		if (result) return previewDeploy(result);
		return action === PullRequestAction.CLOSED
			? previewDeploy({
					previewDeploymentId: null,
					deploymentId: null,
					outcome: PreviewOutcome.UNCHANGED,
					message: PREVIEW_OUTCOME_MESSAGES[PreviewOutcome.UNCHANGED],
				})
			: ignoredDeploy(DeployWebhookIgnoredReason.BRANCH_MISMATCH);
	}

	private async target(
		{ id, organizationId }: Service,
		{ providerType, repository }: PullRequestHook
	): Promise<PreviewTarget | DeployWebhookIgnoredReason> {
		const application = await this.entityManager
			.fork()
			.findOne(Application, { service: id });
		if (!application?.isPreviewDeploymentsActive) {
			return DeployWebhookIgnoredReason.PREVIEWS_OFF;
		}
		const source = activeGitSource(application);
		if (
			activeProviderType(application) !== providerType ||
			source?.kind !== GitSourceKind.PROVIDER ||
			source.repository.toLowerCase() !== repository.toLowerCase()
		) {
			return DeployWebhookIgnoredReason.SOURCE_MISMATCH;
		}
		return {
			provider: await this.providers.findInOrganization(
				organizationId,
				source.providerId
			),
			repository: source.repository,
		};
	}

	private async apply(
		service: Service,
		hook: PullRequestHook & { action: PullRequestAction },
		{ provider, repository }: PreviewTarget
	): Promise<PreviewResult[]> {
		const identity = { ...hook, repository };
		if (hook.action === PullRequestAction.CLOSED) {
			return this.previews.close(provider, identity, service.id);
		}
		const pullRequest = await this.pullRequests.pullRequest(
			hook.providerType,
			provider,
			{ repository, number: hook.number }
		);
		if (!pullRequest?.open) {
			return this.previews.close(
				provider,
				{ ...identity, action: PullRequestAction.CLOSED },
				service.id
			);
		}
		return this.previews.handle(
			provider,
			providerPullRequestEvent(pullRequest, {
				action: hook.action,
				repository,
				sender: hook.sender,
			}),
			service.id
		);
	}
}

function previewDeploy({
	previewDeploymentId,
	deploymentId,
	outcome,
	message,
}: Omit<PreviewResult, 'applicationId'>): DeployWebhookResultDto {
	return {
		deploymentId,
		ignored: null,
		preview: { previewDeploymentId, outcome, message },
	};
}
