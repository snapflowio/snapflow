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
import { HttpStatus, Injectable } from '@nestjs/common';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import {
	AUDIT_ACTOR_TYPE,
	AUDIT_CREDENTIAL_TYPE,
} from '../../audit/constants/audit-principal.constants';
import { AuditService } from '../../audit/services/audit.service';
import { GITHUB_WEBHOOK_AUDIT_ACTOR_ID } from '../constants/github.constants';
import { GitProvider } from '../entities/git-provider.entity';
import {
	GithubInstallationAction,
	type GithubInstallationEvent,
} from '../schemas/github-installation.schema';

@Injectable()
export class GithubInstallationService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly audit: AuditService
	) {}

	apply(
		{ id: providerId }: GitProvider,
		event: GithubInstallationEvent
	): Promise<void> {
		return this.entityManager.fork().transactional(async (manager) => {
			const provider = await manager.findOne(
				GitProvider,
				{ id: providerId },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			if (!provider || !changeInstallation(provider, event)) return;
			this.audit.stageCompletedLog(manager, {
				actorType: AUDIT_ACTOR_TYPE.SYSTEM,
				actorId: GITHUB_WEBHOOK_AUDIT_ACTOR_ID,
				credentialType: AUDIT_CREDENTIAL_TYPE.SYSTEM,
				organizationId: provider.organizationId,
				action: AuditAction.UPDATE,
				targetType: AuditTarget.GIT_PROVIDER,
				targetId: provider.id,
				statusCode: HttpStatus.OK,
				metadata: { installation: event.action },
			});
		});
	}
}

function changeInstallation(
	provider: GitProvider,
	{ action, installation }: GithubInstallationEvent
): boolean {
	const installationId = String(installation.id);
	switch (action) {
		case GithubInstallationAction.CREATED:
		case GithubInstallationAction.UNSUSPEND:
			if (provider.installationId !== null) return false;
			provider.installationId = installationId;
			provider.account = installation.account?.login ?? null;
			provider.installationUrl = installation.html_url;
			return true;
		case GithubInstallationAction.SUSPEND:
			if (provider.installationId !== installationId) return false;
			provider.installationId = null;
			return true;
		case GithubInstallationAction.DELETED:
			if (
				provider.installationId !== installationId &&
				provider.installationUrl !== installation.html_url
			) {
				return false;
			}
			provider.installationId = null;
			provider.account = null;
			provider.installationUrl = null;
			return true;
		default:
			return false;
	}
}
