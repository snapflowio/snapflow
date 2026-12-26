/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable, type NotFoundException } from '@nestjs/common';
import {
	ResourceAccessGuard,
	type ResourceRequest,
} from '../../common/guards/resource-access.guard';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { isValidUuid } from '../../common/utils/uuid.util';
import { GIT_PROVIDER_ERRORS } from '../exceptions/git-provider.exception';
import { GitProviderService } from '../services/git-provider.service';

@Injectable()
export class GitProviderAccessGuard extends ResourceAccessGuard {
	constructor(private readonly providers: GitProviderService) {
		super();
	}

	protected async organizationIdOf(
		{ params: { gitProviderId } }: ResourceRequest,
		authContext: OrganizationAuthContext
	): Promise<string | null> {
		if (!isValidUuid(gitProviderId)) return null;
		const provider = await this.providers.findOne(authContext, gitProviderId);
		return provider.organizationId;
	}

	protected notFound(): NotFoundException {
		return GIT_PROVIDER_ERRORS.notFound();
	}
}
