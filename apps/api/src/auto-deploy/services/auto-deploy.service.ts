/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import { DeployWebhookIgnoredReason } from '@snapflow/schemas/deployment/enums/deploy-webhook-ignored-reason.enum';
import { DeploymentKind } from '@snapflow/schemas/deployment/enums/deployment-kind.enum';
import { DeploymentOwnerKind } from '@snapflow/schemas/deployment/enums/deployment-owner-kind.enum';
import type { AutomaticDeploymentTrigger } from '@snapflow/schemas/deployment/enums/deployment-trigger.enum';
import { GitProviderType } from '@snapflow/schemas/git-provider/enums/git-provider-type.enum';
import { ServiceKind } from '@snapflow/schemas/service/enums/service-kind.enum';
import { TriggerType } from '@snapflow/schemas/service/enums/trigger-type.enum';
import {
	AUDIT_ACTOR_TYPE,
	AUDIT_CREDENTIAL_TYPE,
} from '../../audit/constants/audit-principal.constants';
import { AuditService } from '../../audit/services/audit.service';
import { errorMessage } from '../../common/utils/error/error.util';
import type { Deployment } from '../../deployment/entities/deployment.entity';
import { DeploymentService } from '../../deployment/services/deployment.service';
import { GitProviderService } from '../../git-provider/services/git-provider.service';
import { GitRepositoryService } from '../../git-provider/services/git-repository.service';
import { GitSourceKind } from '../../git-provider/types/git-checkout.types';
import type { GitSourcedService } from '../../git-source/entities/git-sourced-service.entity';
import { GitSourceRegistry } from '../../git-source/services/git-source-registry.service';
import {
	activeGitSource,
	activeProviderType,
} from '../../git-source/utils/git-source.util';
import type { Service } from '../../service/entities/service.entity';
import { ServiceActionService } from '../../service/services/actions/service-action.service';
import { ServiceService } from '../../service/services/service.service';
import {
	DEPLOY_WEBHOOK_AUDIT_ACTOR_ID,
	PUSHER_MAXIMUM_LENGTH,
} from '../constants/auto-deploy.constants';
import type { DeployWebhookResultDto } from '../dto/auto-deploy.dto';
import { AUTO_DEPLOY_ERRORS } from '../exceptions/auto-deploy.exception';
import {
	type DeployEvent,
	DeployEventKind,
	type GitPush,
} from '../types/deploy-event.types';
import {
	type DeployDecision,
	type DeployVerdict,
	ignoredDeploy,
	isIgnored,
	judgeGitPush,
	judgeImagePush,
	REQUESTED_DEPLOY,
} from '../utils/deploy-decision.util';
import { changesWatchedFile } from '../utils/watch-path.util';
import { GithubWebhookDeliveryService } from './github-webhook-delivery.service';

interface PushedService {
	service: Service;
	source: GitSourcedService;
}

@Injectable()
export class AutoDeployService {
	private readonly logger = new Logger(AutoDeployService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly services: ServiceService,
		private readonly sources: GitSourceRegistry,
		private readonly actions: ServiceActionService,
		private readonly deployments: DeploymentService,
		private readonly providers: GitProviderService,
		private readonly repositories: GitRepositoryService,
		private readonly audit: AuditService,
		private readonly deliveries: GithubWebhookDeliveryService
	) {}

	async deploy(
		service: Service,
		event: DeployEvent,
		trigger: AutomaticDeploymentTrigger
	): Promise<DeployWebhookResultDto> {
		const source = await this.sources.find(this.entityManager, service);
		if (!source) throw AUTO_DEPLOY_ERRORS.webhookNotFound();
		const record: PushedService = { service, source };
		const verdict = await this.judge(record, event);
		if (isIgnored(verdict)) return ignoredDeploy(verdict);
		const { id } = await this.enqueue(record, verdict, trigger);
		return { deploymentId: id, ignored: null, preview: null };
	}

	async deployOnce(
		delivery: string,
		service: Service,
		event: DeployEvent,
		trigger: AutomaticDeploymentTrigger
	): Promise<DeployWebhookResultDto> {
		const result = await this.deliveries.once(
			delivery,
			service.id,
			() => this.deploy(service, event, trigger),
			({ deploymentId }) => deploymentId !== null
		);
		return result ?? ignoredDeploy(DeployWebhookIgnoredReason.ALREADY_HANDLED);
	}

	private async judge(
		record: PushedService,
		event: DeployEvent
	): Promise<DeployVerdict> {
		if (!record.service.autoDeploy) {
			return DeployWebhookIgnoredReason.AUTO_DEPLOY_OFF;
		}
		switch (event.kind) {
			case DeployEventKind.REQUEST:
				return REQUESTED_DEPLOY;
			case DeployEventKind.UNSUPPORTED:
			case DeployEventKind.PULL_REQUEST:
				return DeployWebhookIgnoredReason.UNSUPPORTED_EVENT;
			case DeployEventKind.GIT_PUSH:
				return (
					firstDeploying(
						await Promise.all(
							event.pushes.map((push) => this.judgePush(record, push))
						)
					) ?? DeployWebhookIgnoredReason.UNSUPPORTED_EVENT
				);
			case DeployEventKind.IMAGE_PUSH:
				return (
					firstDeploying(
						event.images.map((image) => judgeImagePush(record.source, image))
					) ?? DeployWebhookIgnoredReason.IMAGE_MISMATCH
				);
		}
	}

	private async judgePush(
		record: PushedService,
		push: GitPush
	): Promise<DeployVerdict> {
		const { watchPaths } = record.source;
		const verdict = judgeGitPush(record.source, push);
		if (
			isIgnored(verdict) ||
			push.refType === TriggerType.TAG ||
			!watchPaths?.length
		) {
			return verdict;
		}
		const changedFiles =
			push.changedFiles ?? (await this.fetchChangedFiles(record, push));
		return !changedFiles || changesWatchedFile(watchPaths, changedFiles)
			? verdict
			: DeployWebhookIgnoredReason.NO_WATCHED_CHANGES;
	}

	private async fetchChangedFiles(
		{ service, source: sourced }: PushedService,
		{ commit, previousCommitId }: GitPush
	): Promise<readonly string[] | null> {
		const source = activeGitSource(sourced);
		if (
			activeProviderType(sourced) !== GitProviderType.BITBUCKET ||
			source?.kind !== GitSourceKind.PROVIDER ||
			!commit ||
			!previousCommitId
		) {
			return null;
		}
		try {
			return await this.repositories.changedFiles(
				await this.providers.findInOrganization(
					service.organizationId,
					source.providerId
				),
				source.repository,
				previousCommitId,
				commit.id
			);
		} catch (error) {
			this.logger.warn(
				`Could not list the changed files of a push to service ${service.id}, so it deploys: ${errorMessage(error)}`
			);
			return null;
		}
	}

	private enqueue(
		{
			service: { organizationId, id: serviceId, kind },
			source: { cancelPreviousDeployments },
		}: PushedService,
		{ title, description, commit, pusher }: DeployDecision,
		trigger: AutomaticDeploymentTrigger
	): Promise<Deployment> {
		const triggeredBy = pusher?.slice(0, PUSHER_MAXIMUM_LENGTH) ?? null;
		return this.entityManager.transactional(async (manager) => {
			const service = await this.services.require(
				manager,
				organizationId,
				serviceId,
				LockMode.PESSIMISTIC_WRITE
			);
			const owner = { kind: DeploymentOwnerKind.SERVICE, id: serviceId };
			const active =
				commit &&
				(await this.deployments.activeForCommit(manager, owner, commit));
			if (active) return active;
			await this.deployments.supersede(
				manager,
				owner,
				cancelPreviousDeployments
			);
			const deployment = await this.actions.enqueueFor(
				manager,
				service,
				DeploymentKind.DEPLOY,
				{ title, description },
				{ trigger, triggeredBy, sourceCommit: commit }
			);
			this.audit.stageCompletedLog(manager, {
				actorType: AUDIT_ACTOR_TYPE.SYSTEM,
				actorId: DEPLOY_WEBHOOK_AUDIT_ACTOR_ID,
				credentialType: AUDIT_CREDENTIAL_TYPE.SYSTEM,
				organizationId,
				action: AuditAction.DEPLOY,
				targetType:
					kind === ServiceKind.COMPOSE
						? AuditTarget.COMPOSE
						: AuditTarget.APPLICATION,
				targetId: serviceId,
				statusCode: HttpStatus.OK,
				metadata: { deploymentId: deployment.id, trigger, triggeredBy },
			});
			return deployment;
		});
	}
}

function firstDeploying(
	verdicts: readonly DeployVerdict[]
): DeployVerdict | undefined {
	return verdicts.find((verdict) => !isIgnored(verdict)) ?? verdicts[0];
}
