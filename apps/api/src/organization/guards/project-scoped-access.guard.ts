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
import {
	ResourceAccessGuard,
	type ResourceRequest,
} from '../../common/guards/resource-access.guard';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { MemberAccessService } from '../services/member-access.service';
import type { ScopedProjectLocation } from '../utils/project-scope.util';

@Injectable()
export abstract class ProjectScopedAccessGuard extends ResourceAccessGuard {
	constructor(
		protected readonly entityManager: EntityManager,
		private readonly memberAccess: MemberAccessService
	) {
		super();
	}

	protected abstract locate(
		request: ResourceRequest
	): Promise<ScopedProjectLocation | null>;

	protected async organizationIdOf(
		request: ResourceRequest,
		authContext: OrganizationAuthContext
	): Promise<string | null> {
		const location = await this.locate(request);
		if (!location || location.organizationId !== authContext.organizationId) {
			return null;
		}
		return (await this.memberAccess.allows(authContext, location))
			? location.organizationId
			: null;
	}
}
