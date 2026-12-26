/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { RequestContext } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { DeploymentOwnerKind } from '@snapflow/schemas/deployment/enums/deployment-owner-kind.enum';
import {
	type ApplicationRecord,
	ApplicationService,
} from '../../application/services/application.service';
import { ApplicationBuildService } from '../../application/services/application-build.service';
import { portVariables } from '../../application/utils/application-port.util';
import { errorMessage } from '../../common/utils/error/error.util';
import { DeploymentHandler } from '../../deployment/decorators/deployment-handler.decorator';
import { DEPLOYMENT_ERRORS } from '../../deployment/exceptions/deployment.exception';
import type {
	DeploymentHandlerTarget,
	DeploymentStepContext,
	DeploymentStepHandler,
} from '../../deployment/types/deployment-handler.types';
import { isDeploymentResumable } from '../../deployment/utils/deployment-resumption.util';
import { domainUrl } from '../../domain/utils/domain-url.util';
import { GitCheckoutService } from '../../git-provider/services/git-checkout.service';
import { sourceVariables } from '../../git-source/utils/source-variables.util';
import { SERVICE_VARIABLE } from '../../service/constants/service.constants';
import { ServiceEnvResolver } from '../../service/services/configuration/service-env-resolver.service';
import {
	PREVIEW_LOG,
	PREVIEW_STEPS,
} from '../constants/preview-deployment.constants';
import type { PreviewDeployment } from '../entities/preview-deployment.entity';
import { PreviewCommentStatus } from '../enums/preview-comment-status.enum';
import { previewSource } from '../utils/preview-source.util';
import { PreviewCommentService } from './preview-comment.service';
import { PreviewDeploymentService } from './preview-deployment.service';
import { PreviewRolloutService } from './preview-rollout.service';
import { PreviewRoutingService } from './preview-routing.service';

interface PreviewRun {
	preview: PreviewDeployment;
	record: ApplicationRecord;
	url: string;
}

@Injectable()
@DeploymentHandler()
export class PreviewDeploymentHandler implements DeploymentStepHandler {
	readonly targets: readonly DeploymentHandlerTarget[] = [
		{ ownerKind: DeploymentOwnerKind.PREVIEW, serviceKind: null },
	];

	constructor(
		private readonly entityManager: EntityManager,
		private readonly applications: ApplicationService,
		private readonly builds: ApplicationBuildService,
		private readonly checkouts: GitCheckoutService,
		private readonly env: ServiceEnvResolver,
		private readonly previews: PreviewDeploymentService,
		private readonly routing: PreviewRoutingService,
		private readonly rollouts: PreviewRolloutService,
		private readonly comments: PreviewCommentService
	) {}

	run(context: DeploymentStepContext): Promise<void> {
		return RequestContext.create(this.entityManager, () =>
			this.deploy(context)
		);
	}

	assertRestorable(): void {
		throw DEPLOYMENT_ERRORS.rollbackOutdated();
	}

	private async deploy(context: DeploymentStepContext): Promise<void> {
		const run = await this.prepare(context);
		const { preview } = run;
		await context.log([
			PREVIEW_LOG.source(
				preview.pullRequestNumber,
				preview.branch,
				preview.commit
			),
			PREVIEW_LOG.isolated,
		]);
		await this.comment(context, run, PreviewCommentStatus.BUILDING);
		try {
			await this.release(context, run);
		} catch (error) {
			if (!isDeploymentResumable(error, context.interruption)) {
				await this.comment(context, run, PreviewCommentStatus.FAILED);
			}
			throw error;
		}
		await this.comment(context, run, PreviewCommentStatus.DONE);
	}

	private prepare({ deployment }: DeploymentStepContext): Promise<PreviewRun> {
		return this.entityManager.fork().transactional(async (manager) => {
			const preview = await this.previews.assertHeld(manager, deployment);
			const record = await this.applications.findOne(
				preview.organizationId,
				preview.serviceId
			);
			const domain = await this.routing.applySettings(
				manager,
				preview,
				record.application
			);
			return { preview, record, url: domainUrl(domain) };
		});
	}

	private async release(
		context: DeploymentStepContext,
		{ preview, record, url }: PreviewRun
	): Promise<void> {
		const { service, application } = record;
		const source = previewSource(application, preview);
		const secrets = this.applications.secrets(record);
		const urlVariables = {
			[SERVICE_VARIABLE.URL]: url,
			[SERVICE_VARIABLE.DEPLOY_URL]: url,
		};
		const provided = {
			...sourceVariables(preview.branch, preview.commit),
			...urlVariables,
		};
		const resolve = (text: string) =>
			this.env.resolveText(service, text, provided);
		const env = await resolve(secrets.previewEnv);
		const { image, registry } = await context.step(PREVIEW_STEPS.BUILD, () =>
			this.builds.buildVariant(context, record, {
				previewDeploymentId: preview.id,
				checkout: () => this.checkouts.checkout(preview.organizationId, source),
				inputs: async () => ({
					env,
					arguments: await resolve(secrets.previewBuildArgs),
					secrets: await resolve(secrets.previewBuildSecrets),
					url: urlVariables,
				}),
			})
		);
		const previewRelease = {
			preview,
			service,
			application,
			image,
			registry,
			env: {
				...portVariables(application, application.previewPort),
				...provided,
				...env,
			},
			url,
		};
		const commandRelease = await context.step(PREVIEW_STEPS.ROLLOUT, () =>
			this.rollouts.rollOut(context, previewRelease)
		);
		await this.rollouts.runPostDeploy(context, previewRelease, commandRelease);
	}

	private async comment(
		context: DeploymentStepContext,
		{ preview, record, url }: PreviewRun,
		status: PreviewCommentStatus
	): Promise<void> {
		try {
			if (!(await this.previews.isLatest(context.deployment))) return;
			await this.comments.show(preview, record.service, status, url);
		} catch (error) {
			if (isDeploymentResumable(error, context.interruption)) throw error;
			await context.log([PREVIEW_LOG.commentFailed(errorMessage(error))]);
		}
	}
}
