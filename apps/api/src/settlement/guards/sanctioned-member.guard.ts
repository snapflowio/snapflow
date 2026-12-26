/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import {
	CanActivate,
	ExecutionContext,
	ForbiddenException,
	Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { PUBLIC_ENDPOINT_KEY } from '../../auth/decorators/public-endpoint.decorator';
import { SANCTIONED_PERSON_ACCESS_KEY } from '../../auth/decorators/sanctioned-person-access.decorator';
import { SAFE_HTTP_METHODS } from '../../common/constants/http-method.constants';
import { isOrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { apiError } from '../../common/utils/error/api-error.util';
import {
	RequiredAnyOrganizationPermissions,
	RequiredOrganizationPermissions,
} from '../../organization/decorators/required-organization-permissions.decorator';
import {
	SANCTIONS_MEMBER_ACCESS_SUSPENDED_MESSAGE,
	SanctionsCaseErrorCode,
} from '../constants/sanctions.constants';
import { holdsOwnerRole } from '../queries/sanctions/member-organizations.query';
import { personAccessSuspended } from '../queries/sanctions/person-access.query';

@Injectable()
export class SanctionedMemberGuard implements CanActivate {
	constructor(
		private readonly reflector: Reflector,
		private readonly entityManager: EntityManager
	) {}

	async canActivate(context: ExecutionContext): Promise<boolean> {
		const request = context.switchToHttp().getRequest<Request>();
		const { user } = request;
		const targets = [context.getHandler(), context.getClass()];
		if (
			!isOrganizationAuthContext(user) ||
			this.reflector.getAllAndOverride<boolean>(PUBLIC_ENDPOINT_KEY, targets) ||
			this.reflector.getAllAndOverride<boolean>(
				SANCTIONED_PERSON_ACCESS_KEY,
				targets
			) ||
			(holdsOwnerRole(user.memberRoles) &&
				this.organizationStopDecides(request.method, targets))
		) {
			return true;
		}
		if (await personAccessSuspended(this.entityManager.fork(), user.userId)) {
			throw new ForbiddenException(
				apiError(
					SanctionsCaseErrorCode.MEMBER_ACCESS_SUSPENDED,
					SANCTIONS_MEMBER_ACCESS_SUSPENDED_MESSAGE
				)
			);
		}
		return true;
	}

	private organizationStopDecides(
		method: string,
		targets: Parameters<Reflector['getAllAndOverride']>[1]
	): boolean {
		return (
			SAFE_HTTP_METHODS.has(method.toUpperCase()) ||
			this.reflector.getAllAndOverride(
				RequiredOrganizationPermissions,
				targets
			) !== undefined ||
			this.reflector.getAllAndOverride(
				RequiredAnyOrganizationPermissions,
				targets
			) !== undefined
		);
	}
}
