/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createHmac } from 'node:crypto';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { DeploymentTrigger } from '@snapflow/schemas/deployment/enums/deployment-trigger.enum';
import type { Request, Response } from 'express';
import * as z from 'zod';
import { errorMessage } from '../../common/utils/error/error.util';
import { secretsEqual } from '../../common/utils/secret-comparison.util';
import type { GitProvider } from '../../git-provider/entities/git-provider.entity';
import { githubInstallationEventSchema } from '../../git-provider/schemas/github-installation.schema';
import { GitProviderService } from '../../git-provider/services/git-provider.service';
import { GithubAppService } from '../../git-provider/services/github-app.service';
import { GithubInstallationService } from '../../git-provider/services/github-installation.service';
import { GithubRepositoryIdentityService } from '../../git-provider/services/github-repository-identity.service';
import { OrganizationService } from '../../organization/services/organization.service';
import { PullRequestAction } from '../../preview-deployment/enums/pull-request-action.enum';
import { PullRequestPreviewService } from '../../preview-deployment/services/pull-request-preview.service';
import { ServiceService } from '../../service/services/service.service';
import {
	CHANGED_PREVIEW_OUTCOMES,
	GITHUB_WEBHOOK,
	MAXIMUM_SERVICES_PER_PUSH,
} from '../constants/auto-deploy.constants';
import type { GithubWebhookResult } from '../dto/auto-deploy.dto';
import { GithubWebhookEvent } from '../enums/github-webhook-event.enum';
import { AUTO_DEPLOY_ERRORS } from '../exceptions/auto-deploy.exception';
import { githubServiceIds } from '../queries/pushed-service.query';
import { githubPushSchema } from '../schemas/git-push.schema';
import {
	pullRequestActionSchema,
	pullRequestSchema,
} from '../schemas/pull-request.schema';
import type { WebhookRepository } from '../schemas/webhook-payload.schema';
import { type DeployEvent, DeployEventKind } from '../types/deploy-event.types';
import { gitPush } from '../utils/git-push.util';
import {
	isHandledPullRequestAction,
	pullRequestEvent,
} from '../utils/pull-request.util';
import {
	githubWebhookBody,
	webhookPayload,
} from '../utils/webhook-payload.util';
import { AutoDeployService } from './auto-deploy.service';
import { GithubWebhookDeliveryService } from './github-webhook-delivery.service';

const NOTHING_DEPLOYED: GithubWebhookResult = {
	services: [],
	previews: [],
};

const ALREADY_HANDLED: GithubWebhookResult = {
	...NOTHING_DEPLOYED,
	message:
		'This delivery was already handled, so nothing changed. Deploy the service or preview yourself to run it again.',
};

const DELIVERY_SUBJECT = {
	PREVIEWS: 'previews',
	INSTALLATION: 'installation',
} as const;

const providerIdSchema = z.uuid();

@Injectable()
export class GithubWebhookService {
	private readonly logger = new Logger(GithubWebhookService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly providers: GitProviderService,
		private readonly apps: GithubAppService,
		private readonly installations: GithubInstallationService,
		private readonly identities: GithubRepositoryIdentityService,
		private readonly organizations: OrganizationService,
		private readonly services: ServiceService,
		private readonly autoDeploys: AutoDeployService,
		private readonly previews: PullRequestPreviewService,
		private readonly deliveries: GithubWebhookDeliveryService
	) {}

	async receive(
		providerId: string,
		request: Request,
		response: Response
	): Promise<GithubWebhookResult> {
		const signature = request.get(GITHUB_WEBHOOK.SIGNATURE_HEADER);
		const provider =
			signature &&
			GITHUB_WEBHOOK.SIGNATURE_PATTERN.test(signature) &&
			providerIdSchema.safeParse(providerId).success
				? await this.providers.findGithubApp(providerId)
				: null;
		if (!provider || !signature) throw AUTO_DEPLOY_ERRORS.signatureInvalid();
		const body = await this.readBody(provider, request, response);
		this.assertSigned(provider, body, signature);
		const payload = webhookPayload(request);
		const delivery = this.deliveries.identify(provider.id, body);
		switch (request.get(GITHUB_WEBHOOK.EVENT_HEADER)) {
			case GithubWebhookEvent.PUSH:
				return this.pushed(provider, payload, delivery);
			case GithubWebhookEvent.PULL_REQUEST:
				return this.pullRequestChanged(provider, payload, delivery);
			case GithubWebhookEvent.INSTALLATION:
				return this.installationChanged(provider, payload, delivery);
			default:
				return NOTHING_DEPLOYED;
		}
	}

	private async readBody(
		{ id, organizationId }: GitProvider,
		request: Request,
		response: Response
	): Promise<Buffer> {
		try {
			return await githubWebhookBody(request, response);
		} catch (error) {
			this.logger.warn(
				`Could not read a webhook of git provider ${id} of organization ${organizationId}: ${errorMessage(error)}`
			);
			throw error;
		}
	}

	private assertSigned(
		provider: GitProvider,
		body: Buffer,
		signature: string
	): void {
		const digest = createHmac(
			GITHUB_WEBHOOK.SIGNATURE_ALGORITHM,
			this.apps.webhookSecret(provider)
		)
			.update(body)
			.digest('hex');
		if (
			!secretsEqual(`${GITHUB_WEBHOOK.SIGNATURE_PREFIX}${digest}`, signature)
		) {
			throw AUTO_DEPLOY_ERRORS.signatureInvalid();
		}
	}

	private async installationChanged(
		provider: GitProvider,
		payload: unknown,
		delivery: string
	): Promise<GithubWebhookResult> {
		const event = githubInstallationEventSchema.safeParse(payload).data;
		if (!event) throw AUTO_DEPLOY_ERRORS.payloadInvalid();
		const result = await this.deliveries.once(
			delivery,
			DELIVERY_SUBJECT.INSTALLATION,
			async () => {
				await this.installations.apply(provider, event);
				return NOTHING_DEPLOYED;
			},
			() => true
		);
		return result ?? ALREADY_HANDLED;
	}

	private async pullRequestChanged(
		provider: GitProvider,
		payload: unknown,
		delivery: string
	): Promise<GithubWebhookResult> {
		const event = pullRequestActionSchema.safeParse(payload).data;
		if (!event) throw AUTO_DEPLOY_ERRORS.payloadInvalid();
		if (!isHandledPullRequestAction(event)) return NOTHING_DEPLOYED;
		const pullRequest = pullRequestSchema.safeParse(payload).data;
		if (!pullRequest) throw AUTO_DEPLOY_ERRORS.payloadInvalid();
		if (pullRequest.action !== PullRequestAction.CLOSED) {
			await this.organizations.assertActive(provider.organizationId);
		}
		await this.adopt(provider, pullRequest.repository);
		const previews = await this.deliveries.once(
			delivery,
			DELIVERY_SUBJECT.PREVIEWS,
			() => this.previews.handle(provider, pullRequestEvent(pullRequest)),
			(results) =>
				results.some(({ outcome }) => CHANGED_PREVIEW_OUTCOMES.has(outcome))
		);
		return previews ? { ...NOTHING_DEPLOYED, previews } : ALREADY_HANDLED;
	}

	private async pushed(
		provider: GitProvider,
		payload: unknown,
		delivery: string
	): Promise<GithubWebhookResult> {
		const push = githubPushSchema.safeParse(payload).data;
		if (!push) throw AUTO_DEPLOY_ERRORS.payloadInvalid();
		const { id: providerId, organizationId } = provider;
		await this.organizations.assertActive(organizationId);
		const repositoryId = await this.adopt(provider, push.repository);
		const repository = push.repository.full_name;
		const serviceIds = await githubServiceIds(
			this.entityManager,
			providerId,
			repositoryId,
			MAXIMUM_SERVICES_PER_PUSH + 1
		);
		if (serviceIds.length > MAXIMUM_SERVICES_PER_PUSH) {
			this.logger.warn(
				`A push to ${repository} only deploys the first ${MAXIMUM_SERVICES_PER_PUSH} services of organization ${organizationId}`
			);
		}
		const event: DeployEvent = {
			kind: DeployEventKind.GIT_PUSH,
			pushes: [gitPush(push)],
		};
		const services: GithubWebhookResult['services'] = [];
		const failures: unknown[] = [];
		for (const serviceId of serviceIds.slice(0, MAXIMUM_SERVICES_PER_PUSH)) {
			try {
				const result = await this.autoDeploys.deployOnce(
					delivery,
					await this.services.findOne(organizationId, serviceId),
					event,
					DeploymentTrigger.GIT_PROVIDER
				);
				services.push({ serviceId, ...result });
			} catch (error) {
				this.logger.error(
					`A push to ${repository} could not deploy service ${serviceId}: ${errorMessage(error)}`
				);
				failures.push(error);
			}
		}
		if (failures.length > 0) throw failures[0];
		return { ...NOTHING_DEPLOYED, services };
	}

	private async adopt(
		provider: GitProvider,
		{ id, full_name: fullName }: WebhookRepository
	): Promise<string> {
		const repositoryId = String(id);
		await this.identities.adopt(provider, repositoryId, fullName);
		return repositoryId;
	}
}
