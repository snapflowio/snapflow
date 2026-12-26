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
import { ApplicationSourceType } from '@snapflow/schemas/application/enums/application-source-type.enum';
import type { Application } from '../../application/entities/application.entity';
import { ApplicationService } from '../../application/services/application.service';
import { changesWatchedFile } from '../../auto-deploy/utils/watch-path.util';
import { errorMessage } from '../../common/utils/error/error.util';
import type { GitProvider } from '../../git-provider/entities/git-provider.entity';
import { GitPullRequestService } from '../../git-provider/services/git-pull-request.service';
import { GitRepositoryService } from '../../git-provider/services/git-repository.service';
import { repositoryNameParts } from '../../git-provider/utils/git-namespace.util';
import { asksToSkip } from '../../git-source/utils/skip-keyword.util';
import { PREVIEW_OUTCOME_MESSAGES } from '../constants/preview-deployment.constants';
import { PreviewDeployment } from '../entities/preview-deployment.entity';
import { PreviewOutcome } from '../enums/preview-outcome.enum';
import { PullRequestAction } from '../enums/pull-request-action.enum';
import {
	previewApplicationIds,
	pullRequestPreviewIds,
} from '../queries/preview-application.query';
import type {
	PreviewResult,
	PreviewVerdict,
	PullRequestEvent,
	PullRequestIdentity,
} from '../types/pull-request.types';
import { PreviewCommentService } from './preview-comment.service';
import { PreviewDeploymentService } from './preview-deployment.service';
import { PreviewRemovalService } from './preview-removal.service';
import { PullRequestStateService } from './pull-request-state.service';

const RETARGETING_ACTIONS: ReadonlySet<PullRequestAction> = new Set([
	PullRequestAction.EDITED,
	PullRequestAction.UPDATED,
]);

const LABEL_REMOVING_ACTIONS: ReadonlySet<PullRequestAction> = new Set([
	PullRequestAction.UNLABELED,
	PullRequestAction.UPDATED,
]);

const UNLABELED_SOURCES: ReadonlySet<ApplicationSourceType> = new Set([
	ApplicationSourceType.BITBUCKET,
]);

@Injectable()
export class PullRequestPreviewService {
	private readonly logger = new Logger(PullRequestPreviewService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly applications: ApplicationService,
		private readonly previews: PreviewDeploymentService,
		private readonly removals: PreviewRemovalService,
		private readonly comments: PreviewCommentService,
		private readonly pullRequests: GitPullRequestService,
		private readonly states: PullRequestStateService,
		private readonly repositories: GitRepositoryService
	) {}

	async handle(
		provider: GitProvider,
		event: PullRequestEvent,
		applicationId: string | null = null
	): Promise<PreviewResult[]> {
		if (event.action === PullRequestAction.CLOSED) {
			return this.close(provider, event, applicationId);
		}
		const applicationIds = await previewApplicationIds(
			this.entityManager.fork(),
			{
				providerType: provider.type,
				providerId: provider.id,
				...repositoryNameParts(event.repository),
				branch: event.baseBranch,
				serviceId: applicationId,
			}
		);
		const left = RETARGETING_ACTIONS.has(event.action)
			? await this.remove(provider, event, applicationIds, applicationId)
			: [];
		return [
			...left,
			...(await this.forEach(event, applicationIds, (applicationId) =>
				this.apply(provider, applicationId, event)
			)),
		];
	}

	close(
		provider: GitProvider,
		pullRequest: PullRequestIdentity,
		applicationId: string | null
	): Promise<PreviewResult[]> {
		return this.remove(provider, pullRequest, [], applicationId);
	}

	private async remove(
		provider: GitProvider,
		event: PullRequestIdentity,
		keptApplicationIds: readonly string[],
		applicationId: string | null
	): Promise<PreviewResult[]> {
		const manager = this.entityManager.fork();
		const previews = await manager.find(PreviewDeployment, {
			id: {
				$in: await pullRequestPreviewIds(manager, {
					providerType: provider.type,
					providerId: provider.id,
					...repositoryNameParts(event.repository),
					pullRequestId: event.id,
				}),
			},
			serviceId: {
				$nin: [...keptApplicationIds],
				...(applicationId !== null && { $eq: applicationId }),
			},
		});
		const byService = new Map(
			previews.map((preview) => [preview.serviceId, preview])
		);
		return this.forEach(event, [...byService.keys()], (serviceId) =>
			this.removePreview(byService.get(serviceId) ?? null)
		);
	}

	private async forEach(
		event: PullRequestIdentity,
		applicationIds: readonly string[],
		work: (applicationId: string) => Promise<PreviewVerdict>
	): Promise<PreviewResult[]> {
		const results: PreviewResult[] = [];
		const failures: unknown[] = [];
		for (const applicationId of applicationIds) {
			try {
				const verdict = await work(applicationId);
				results.push({
					applicationId,
					...verdict,
					message: PREVIEW_OUTCOME_MESSAGES[verdict.outcome],
				});
			} catch (error) {
				this.logger.error(
					`The ${event.action} event of pull request ${event.number} of ${event.repository} failed for application ${applicationId}: ${errorMessage(error)}`
				);
				failures.push(error);
			}
		}
		if (failures.length > 0) throw failures[0];
		return results;
	}

	private async apply(
		provider: GitProvider,
		applicationId: string,
		event: PullRequestEvent
	): Promise<PreviewVerdict> {
		const { application } = await this.applications.findOne(
			provider.organizationId,
			applicationId
		);
		const existing = await this.previews.forPullRequest(
			applicationId,
			event.id
		);
		const labeled = hasRequiredLabel(application, event);
		if (LABEL_REMOVING_ACTIONS.has(event.action) && !labeled) {
			return existing
				? this.removePreview(existing)
				: verdict(null, PreviewOutcome.LABEL_MISSING);
		}
		if (event.action === PullRequestAction.UNLABELED) {
			return verdict(existing, PreviewOutcome.UNCHANGED);
		}
		if (!labeled) return verdict(existing, PreviewOutcome.LABEL_MISSING);
		if (
			existing &&
			(event.action === PullRequestAction.LABELED ||
				existing.commit === event.commit)
		) {
			return verdict(existing, PreviewOutcome.UNCHANGED);
		}
		const blocked = await this.blocked(provider, application, event);
		if (blocked) return verdict(existing, blocked);
		const skipped = await this.skipped(provider, application, event);
		const open = await this.states.findOpen(
			provider,
			event.repository,
			event.number
		);
		if (!open) return this.removePreview(existing);
		if (open.commit !== event.commit) {
			return verdict(existing, PreviewOutcome.UNCHANGED);
		}
		if (skipped) {
			if (existing) await this.previews.track(provider, existing, event);
			return verdict(existing, skipped);
		}
		return this.previews.deploy(provider, existing, applicationId, event);
	}

	private async removePreview(
		preview: PreviewDeployment | null
	): Promise<PreviewVerdict> {
		const removed =
			preview !== null && (await this.removals.removeForPullRequest(preview));
		return verdict(
			preview,
			removed ? PreviewOutcome.REMOVED : PreviewOutcome.UNCHANGED
		);
	}

	private async blocked(
		provider: GitProvider,
		{ previewRequireCollaboratorPermissions }: Application,
		event: PullRequestEvent
	): Promise<PreviewOutcome | null> {
		if (event.fromFork) {
			await this.comments.explainBlocked(
				provider,
				event,
				PreviewOutcome.FORK_BLOCKED,
				null
			);
			return PreviewOutcome.FORK_BLOCKED;
		}
		if (!previewRequireCollaboratorPermissions) return null;
		const { level, canWrite } = await this.pullRequests.permission(
			provider,
			event.repository,
			{ name: event.author, id: event.authorId }
		);
		if (canWrite) return null;
		await this.comments.explainBlocked(
			provider,
			event,
			PreviewOutcome.AUTHOR_BLOCKED,
			level
		);
		return PreviewOutcome.AUTHOR_BLOCKED;
	}

	private async skipped(
		provider: GitProvider,
		application: Application,
		event: PullRequestEvent
	): Promise<PreviewOutcome | null> {
		if (await this.asksToSkip(provider, event)) {
			return PreviewOutcome.SKIPPED_BY_COMMIT;
		}
		return (await this.changesWatched(provider, application, event))
			? null
			: PreviewOutcome.NO_WATCHED_CHANGES;
	}

	private async changesWatched(
		provider: GitProvider,
		{ watchPaths }: Application,
		{ repository, number }: PullRequestEvent
	): Promise<boolean> {
		if (!watchPaths?.length) return true;
		try {
			const files = await this.pullRequests.changedFiles(provider, {
				repository,
				number,
			});
			return files === null || changesWatchedFile(watchPaths, files);
		} catch (error) {
			this.logger.warn(
				`Could not list the changed files of pull request ${number} of ${repository}, so its preview deploys: ${errorMessage(error)}`
			);
			return true;
		}
	}

	private async asksToSkip(
		provider: GitProvider,
		{ title, repository, commit }: PullRequestEvent
	): Promise<boolean> {
		if (asksToSkip(title)) return true;
		try {
			const message = await this.repositories.commitMessage(
				provider,
				repository,
				commit
			);
			return asksToSkip(message ?? '');
		} catch (error) {
			this.logger.warn(
				`Could not read the message of commit ${commit} of ${repository}, so its preview deploys: ${errorMessage(error)}`
			);
			return false;
		}
	}
}

function hasRequiredLabel(
	{ previewLabels, sourceType }: Application,
	{ labels }: PullRequestEvent
): boolean {
	return (
		UNLABELED_SOURCES.has(sourceType) ||
		!previewLabels?.length ||
		previewLabels.some((label) => labels.includes(label))
	);
}

function verdict(
	preview: PreviewDeployment | null,
	outcome: PreviewOutcome
): PreviewVerdict {
	return {
		previewDeploymentId: preview?.id ?? null,
		deploymentId: null,
		outcome,
	};
}
