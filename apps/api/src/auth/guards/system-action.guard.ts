/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { AccessDeniedException } from '../../common/exceptions/access-denied.exception';
import {
	type BaseAuthContext,
	isBaseAuthContext,
} from '../../common/types/base-auth-context.types';
import {
	AUTH_CREDENTIAL_TYPES,
	isOrganizationAuthContext,
} from '../../common/types/organization-auth-context.types';
import { getAuthContext } from '../../common/utils/auth-context.util';
import { RequiredSystemRole } from '../../user/decorators/required-system-role.decorator';
import { SystemRole } from '../../user/enums/system-role.enum';
import { AdminMfaRequiredException } from '../../user/exceptions/admin-mfa-required.exception';
import { AdminCredentialPermission } from '../decorators/admin-credential-permission.decorator';
import { isPublicEndpoint } from '../decorators/public-endpoint.decorator';
import { AdminCredentialService } from '../services/admin-credential.service';

type RoleRequirement = SystemRole | SystemRole[] | undefined;

@Injectable()
export class SystemActionGuard implements CanActivate {
	constructor(
		private readonly reflector: Reflector,
		private readonly adminCredentials: AdminCredentialService
	) {}

	async canActivate(context: ExecutionContext): Promise<boolean> {
		if (isPublicEndpoint(context, this.reflector)) {
			return true;
		}

		const authContext = getAuthContext(context, isBaseAuthContext);
		const requirements: readonly RoleRequirement[] = this.reflector.getAll(
			RequiredSystemRole,
			[context.getHandler(), context.getClass()]
		);

		if (!admitsRole(requirements, authContext.role)) {
			throw new AccessDeniedException();
		}
		if (
			authContext.role === SystemRole.ADMIN &&
			requirements.some((requirement) => requirement !== undefined)
		) {
			await this.assertAdminCredential(context);
		}

		return true;
	}

	private async assertAdminCredential(
		context: ExecutionContext
	): Promise<void> {
		const request = context.switchToHttp().getRequest<Request>();
		const { user } = request;
		if (!isOrganizationAuthContext(user)) {
			throw new AccessDeniedException();
		}
		if (user.credential.type === AUTH_CREDENTIAL_TYPES.API_KEY) {
			const permissions = this.reflector.get(
				AdminCredentialPermission,
				context.getHandler()
			);
			if (
				!permissions ||
				!(await this.adminCredentials.apiKeyGrants(user, permissions))
			) {
				throw new AccessDeniedException();
			}
			return;
		}
		if (!request.authSession) {
			throw new AccessDeniedException();
		}
		if (!(await this.adminCredentials.hasSessionSecondFactor(request))) {
			throw new AdminMfaRequiredException();
		}
	}
}

function admitsRole(
	requirements: readonly RoleRequirement[],
	role: BaseAuthContext['role']
): boolean {
	return requirements.every(
		(requirement) =>
			requirement === undefined ||
			[requirement].flat().some((allowedRole) => allowedRole === role)
	);
}
