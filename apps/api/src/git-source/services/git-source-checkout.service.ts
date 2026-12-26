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
import { Injectable } from '@nestjs/common';
import { DeploymentKind } from '@snapflow/schemas/deployment/enums/deployment-kind.enum';
import {
	AUTOMATIC_DEPLOYMENT_TRIGGERS,
	DeploymentTrigger,
} from '@snapflow/schemas/deployment/enums/deployment-trigger.enum';
import { errorMessage } from '../../common/utils/error/error.util';
import { DEFAULT_DEPLOYMENT_DESCRIPTION } from '../../deployment/constants/deployment.constants';
import type { Deployment } from '../../deployment/entities/deployment.entity';
import type { DeploymentStepContext } from '../../deployment/types/deployment-handler.types';
import { GitCheckoutService } from '../../git-provider/services/git-checkout.service';
import type {
	GitCheckout,
	GitSource,
} from '../../git-provider/types/git-checkout.types';
import { SERVICE_DEPLOYMENT_TITLES } from '../../service/constants/service.constants';
import { Service } from '../../service/entities/service.entity';
import {
	commitDescription,
	GIT_SOURCE_LOG,
} from '../constants/git-source.constants';
import type { GitSourcedService } from '../entities/git-sourced-service.entity';
import { commitSubject } from '../utils/commit-subject.util';
import { activeGitSource, tracksSameBranch } from '../utils/git-source.util';
import { GitSourceArchiveService } from './git-source-archive.service';
import { GitSourceRegistry } from './git-source-registry.service';

const REPLACED_TITLES: ReadonlySet<string> = new Set([
	SERVICE_DEPLOYMENT_TITLES.DEPLOY,
	SERVICE_DEPLOYMENT_TITLES.WEBHOOK,
]);

const AUTOMATIC_TRIGGERS: ReadonlySet<DeploymentTrigger> = new Set(
	AUTOMATIC_DEPLOYMENT_TRIGGERS
);

function requestedCommit({
	sourceCommit,
	trigger,
}: Pick<Deployment, 'sourceCommit' | 'trigger'>): string | null {
	return trigger && AUTOMATIC_TRIGGERS.has(trigger) ? null : sourceCommit;
}

@Injectable()
export class GitSourceCheckoutService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly sources: GitSourceRegistry,
		private readonly checkouts: GitCheckoutService,
		private readonly archives: GitSourceArchiveService
	) {}

	async checkout(
		context: DeploymentStepContext,
		service: Service,
		sourced: GitSourcedService
	): Promise<GitCheckout | null> {
		const redeploying = context.deployment.kind === DeploymentKind.REDEPLOY;
		const source = activeGitSource(
			sourced,
			redeploying
				? sourced.lastSourceRevision
				: requestedCommit(context.deployment)
		);
		if (!source) return null;
		const checkout = await this.checkouts.checkout(
			service.organizationId,
			source
		);
		await this.recordRevision(service, source, checkout.commit);
		if (!redeploying) {
			await this.describe(context, checkout.commit, () =>
				this.commitSubject(context, source, checkout.commit)
			);
		}
		const { url, commit, sshKeyId } = checkout;
		if (sshKeyId === null) return checkout;
		const { hash, subject } = await this.archives.fetch(context, {
			organizationId: service.organizationId,
			sshKeyId,
			url,
			commit,
			submodules: sourced.enableSubmodules,
			lfs: sourced.enableLfs,
		});
		if (!redeploying) await this.describe(context, commit, () => subject);
		return { ...checkout, archiveHash: hash };
	}

	private recordRevision(
		{ id }: Service,
		deployed: GitSource,
		revision: string
	): Promise<void> {
		return this.entityManager.fork().transactional(async (manager) => {
			const service = await manager.findOne(
				Service,
				{ id },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			const current = service && (await this.sources.find(manager, service));
			if (current && tracksSameBranch(deployed, activeGitSource(current))) {
				current.lastSourceRevision = revision;
			}
		});
	}

	private async describe(
		context: DeploymentStepContext,
		commit: string,
		readSubject: () => string | null | Promise<string | null>
	): Promise<void> {
		const { title, description, trigger } = context.deployment;
		const deployed = commitDescription(commit);
		const described = description !== DEFAULT_DEPLOYMENT_DESCRIPTION;
		const branchMoved =
			trigger !== DeploymentTrigger.MANUAL &&
			described &&
			description !== deployed;
		const subject =
			branchMoved || REPLACED_TITLES.has(title) ? await readSubject() : null;
		await context.record({
			title:
				subject || (branchMoved ? SERVICE_DEPLOYMENT_TITLES.WEBHOOK : title),
			description: described && !branchMoved ? description : deployed,
		});
	}

	private async commitSubject(
		context: DeploymentStepContext,
		source: GitSource,
		commit: string
	): Promise<string | null> {
		try {
			const message = await this.checkouts.commitMessage(
				context.deployment.organizationId,
				source,
				commit
			);
			return commitSubject(message ?? '');
		} catch (error) {
			await context.log([
				GIT_SOURCE_LOG.commitMessageUnavailable(errorMessage(error)),
			]);
			return null;
		}
	}
}
