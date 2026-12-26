/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	CanActivate,
	ExecutionContext,
	ForbiddenException,
	Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import type { Request } from 'express';
import { SAFE_HTTP_METHODS } from '../../common/constants/http-method.constants';
import { AccessDeniedException } from '../../common/exceptions/access-denied.exception';
import {
	isImpersonatedSession,
	isOrganizationAuthContext,
	type OrganizationAuthContext,
} from '../../common/types/organization-auth-context.types';
import { millisecondsBetween } from '../../common/utils/time.util';
import {
	RequiredAnyOrganizationPermissions,
	RequiredOrganizationPermissions,
} from '../../organization/decorators/required-organization-permissions.decorator';
import { SUSPENDED_ACCESS_KEY } from '../../organization/decorators/suspended-access.decorator';
import type { OrganizationSuspensionKind } from '../../organization/enums/organization-suspension-kind.enum';
import { OrganizationService } from '../../organization/services/organization.service';
import { permissionPairs } from '../../organization/utils/organization-permissions.util';
import { AUTH_ERROR } from '../constants/auth-errors.constants';
import {
	ALL_AUTH_METHODS,
	AuthMethod,
} from '../constants/auth-method.constants';
import { SESSION_FRESH_AGE_SECONDS } from '../constants/auth-security.constants';
import { ALLOW_AUTH_METHODS_KEY } from '../decorators/allow-auth-methods.decorator';
import { ALLOW_IMPERSONATION_KEY } from '../decorators/allow-impersonation.decorator';
import { FORBID_IMPERSONATION_KEY } from '../decorators/forbid-impersonation.decorator';
import { PUBLIC_ENDPOINT_KEY } from '../decorators/public-endpoint.decorator';
import {
	REQUIRE_FRESH_SESSION_KEY,
	type RequireFreshSessionOptions,
} from '../decorators/require-fresh-session.decorator';
import { OrganizationAccessService } from '../services/organization-access.service';
import { isImpersonationAllowed } from '../utils/impersonation.util';

type ReflectionTargets = Parameters<Reflector['getAllAndOverride']>[1];
const SESSION_FRESH_AGE_MILLISECONDS =
	SESSION_FRESH_AGE_SECONDS * MILLISECONDS_PER_SECOND;

@Injectable()
export class AuthorizationGuard implements CanActivate {
	constructor(
		private readonly reflector: Reflector,
		private readonly organizationAccess: OrganizationAccessService,
		private readonly organizations: OrganizationService
	) {}

	async canActivate(context: ExecutionContext): Promise<boolean> {
		const request = context.switchToHttp().getRequest<Request>();
		const targets = [context.getHandler(), context.getClass()];
		if (this.reflector.getAllAndOverride<boolean>(PUBLIC_ENDPOINT_KEY, targets))
			return true;

		const allowedMethods =
			this.reflector.getAllAndOverride<AuthMethod[]>(
				ALLOW_AUTH_METHODS_KEY,
				targets
			) ?? ALL_AUTH_METHODS;
		if (!request.authMethod || !allowedMethods.includes(request.authMethod)) {
			throw new ForbiddenException(AUTH_ERROR.AUTH_METHOD_NOT_ALLOWED);
		}
		const freshSession =
			this.reflector.getAllAndOverride<RequireFreshSessionOptions>(
				REQUIRE_FRESH_SESSION_KEY,
				targets
			);
		if (freshSession) assertFreshSession(request, freshSession);
		if (
			isImpersonated(request.user) &&
			!this.allowsImpersonation(request.method, targets)
		) {
			throw new ForbiddenException(AUTH_ERROR.IMPERSONATION_FORBIDDEN);
		}
		await this.assertOrganizationPermissions(context, request.user);
		return true;
	}

	private allowsImpersonation(
		method: string,
		targets: ReflectionTargets
	): boolean {
		if (
			this.reflector.getAllAndOverride<boolean>(
				FORBID_IMPERSONATION_KEY,
				targets
			)
		) {
			return false;
		}
		const required = this.reflector.getAllAndOverride(
			RequiredOrganizationPermissions,
			targets
		);
		const requiredAny = this.reflector.getAllAndOverride(
			RequiredAnyOrganizationPermissions,
			targets
		);
		if (required === undefined && requiredAny === undefined) {
			return (
				SAFE_HTTP_METHODS.has(method) ||
				this.reflector.getAllAndOverride<boolean>(
					ALLOW_IMPERSONATION_KEY,
					targets
				) === true
			);
		}
		return (
			(required === undefined ||
				permissionPairs(required).every(isImpersonationAllowed)) &&
			(requiredAny === undefined ||
				permissionPairs(requiredAny).some(isImpersonationAllowed))
		);
	}

	private async assertOrganizationPermissions(
		context: ExecutionContext,
		user: Request['user']
	): Promise<void> {
		const targets = [context.getHandler(), context.getClass()];
		const required = this.reflector.getAllAndOverride(
			RequiredOrganizationPermissions,
			targets
		);
		const requiredAny = this.reflector.getAllAndOverride(
			RequiredAnyOrganizationPermissions,
			targets
		);
		if (!required && !requiredAny) return;
		if (!isOrganizationAuthContext(user)) throw new AccessDeniedException();
		await this.organizations.assertActive(
			user.organizationId,
			this.reflector.getAllAndOverride<
				OrganizationSuspensionKind[] | undefined
			>(SUSPENDED_ACCESS_KEY, targets)
		);
		if (
			(required && !(await this.grantsAll(user, permissionPairs(required)))) ||
			(requiredAny &&
				!(await this.grantsAny(user, permissionPairs(requiredAny))))
		) {
			throw new AccessDeniedException();
		}
	}

	private async grantsAll(
		user: OrganizationAuthContext,
		required: ReturnType<typeof permissionPairs>
	): Promise<boolean> {
		const granted = await this.organizationAccess.grantedToContext(
			user,
			required
		);
		return granted.length === required.length;
	}

	private async grantsAny(
		user: OrganizationAuthContext,
		required: ReturnType<typeof permissionPairs>
	): Promise<boolean> {
		return (
			(await this.organizationAccess.grantedToContext(user, required)).length >
			0
		);
	}
}

function isImpersonated(user: Request['user']): boolean {
	return (
		isOrganizationAuthContext(user) && isImpersonatedSession(user.credential)
	);
}

function assertFreshSession(
	request: Request,
	{ allowApiKeys = false }: RequireFreshSessionOptions
): void {
	if (allowApiKeys && request.authMethod === AuthMethod.API_KEY) return;
	if (
		request.authMethod !== AuthMethod.SESSION ||
		!request.authSession ||
		!isFresh(request.authSession.session.createdAt)
	) {
		throw new ForbiddenException(AUTH_ERROR.FRESH_SESSION_REQUIRED);
	}
	if (isImpersonated(request.user)) {
		throw new ForbiddenException(AUTH_ERROR.IMPERSONATION_FORBIDDEN);
	}
}

function isFresh(createdAt: Date): boolean {
	return (
		millisecondsBetween(new Date(createdAt), new Date()) <
		SESSION_FRESH_AGE_MILLISECONDS
	);
}
