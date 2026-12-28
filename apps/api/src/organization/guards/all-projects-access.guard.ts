/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type CanActivate,
	type ExecutionContext,
	ForbiddenException,
	Injectable,
} from '@nestjs/common';
import { isOrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { getAuthContext } from '../../common/utils/auth-context.util';
import { apiError } from '../../common/utils/error/api-error.util';
import { OrganizationErrorCode } from '../enums/organization-error-code.enum';
import { MemberAccessService } from '../services/member-access.service';

@Injectable()
export class AllProjectsAccessGuard implements CanActivate {
	constructor(private readonly memberAccess: MemberAccessService) {}

	async canActivate(context: ExecutionContext): Promise<boolean> {
		const scope = await this.memberAccess.scopeOf(
			getAuthContext(context, isOrganizationAuthContext)
		);
		if (!scope.unrestricted) {
			throw new ForbiddenException(
				apiError(
					OrganizationErrorCode.ALL_PROJECTS_REQUIRED,
					'This resource receives data of every project of the organization, so only owners and admins can use it. API keys must also have no project limit.'
				)
			);
		}
		return true;
	}
}
