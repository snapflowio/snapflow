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
	ConflictException,
	ExecutionContext,
	ForbiddenException,
	Injectable,
	UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ORGANIZATION_CONTEXT_HEADER } from '@snapflow/organization-access';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import type { Request } from 'express';
import { SAFE_HTTP_METHODS } from '../../common/constants/http-method.constants';
import { CommonErrorCode } from '../../common/enums/common-error-code.enum';
import { AccessDeniedException } from '../../common/exceptions/access-denied.exception';
import {
	isImpersonatedSession,
	isOrganizationAuthContext,
	type OrganizationAuthContext,
} from '../../common/types/organization-auth-context.types';
import {
	apiError,
	commonApiError,
} from '../../common/utils/error/api-error.util';
import { millisecondsBetween } from '../../common/utils/time.util';
import { TypedConfigService } from '../../config/services/typed-config.service';
import {
	evaluatedCredential,
	FailedAuthenticationLimiter,
} from '../../infra/rate-limit/services/failed-authentication-limiter.service';
import { ORGANIZATION_ERROR } from '../../organization/constants/organization-errors.constants';
import {
	RequiredAnyOrganizationPermissions,
	RequiredOrganizationPermissions,
} from '../../organization/decorators/required-organization-permissions.decorator';
import { OrganizationService } from '../../organization/services/organization.service';
import {
	grantsPermission,
	type PermissionPair,
	permissionPairs,
} from '../../organization/utils/organization-permissions.util';
import { AUTH_ERROR } from '../constants/auth-errors.constants';
import { AuthMethod } from '../constants/auth-method.constants';
import {
	IMPERSONATION_FORBIDDEN_PERMISSIONS,
	SESSION_FRESH_AGE_SECONDS,
} from '../constants/auth-security.constants';
import { ALLOW_AUTH_METHODS_KEY } from '../decorators/allow-auth-methods.decorator';
import { FORBID_IMPERSONATION_KEY } from '../decorators/forbid-impersonation.decorator';
import { PUBLIC_ENDPOINT_KEY } from '../decorators/public-endpoint.decorator';
import { REQUIRE_FRESH_SESSION_KEY } from '../decorators/require-fresh-session.decorator';
import { AuthErrorCode } from '../enums/auth-error-code.enum';
import {
	AuthAddonService,
	type AuthenticationResult,
} from '../services/auth-addon.service';
import { OrganizationAccessService } from '../services/organization-access.service';
import { assertOrganizationContext } from '../utils/organization-context.util';

const ORIGIN_HEADER = 'origin';
const FETCH_SITE_HEADER = 'sec-fetch-site';
const ORIGINLESS_FETCH_SITES: ReadonlySet<string> = new Set([
	'same-origin',
	'none',
]);
const ALL_AUTH_METHODS: readonly AuthMethod[] = Object.values(AuthMethod);

type ReflectionTargets = Parameters<Reflector['getAllAndOverride']>[1];
const SESSION_FRESH_AGE_MILLISECONDS =
	SESSION_FRESH_AGE_SECONDS * MILLISECONDS_PER_SECOND;

@Injectable()
export class SnapflowAuthGuard implements CanActivate {
	constructor(
		private readonly reflector: Reflector,
		private readonly authAddonService: AuthAddonService,
		private readonly organizationAccess: OrganizationAccessService,
		private readonly organizations: OrganizationService,
		private readonly configService: TypedConfigService,
		private readonly failedAuthentication: FailedAuthenticationLimiter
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
		const result = await this.failedAuthentication.guard(
			request,
			async () => {
				const authenticated = await this.authAddonService.authenticate(
					request,
					ALL_AUTH_METHODS
				);
				if (!authenticated) {
					throw new UnauthorizedException(
						commonApiError(CommonErrorCode.UNAUTHORIZED)
					);
				}
				return authenticated;
			},
			evaluatedCredential(request.headers, ALL_AUTH_METHODS)
		);
		if (!allowedMethods.includes(result.method)) {
			throw new ForbiddenException(AUTH_ERROR.AUTH_METHOD_NOT_ALLOWED);
		}

		request.user = result.user;
		request.authMethod = result.method;
		request.authSession =
			result.method === AuthMethod.SESSION ? result.authSession : undefined;
		if (
			this.reflector.getAllAndOverride<boolean>(
				REQUIRE_FRESH_SESSION_KEY,
				targets
			)
		) {
			assertFreshSession(result);
		}
		if (
			isImpersonatedSession(result.user.credential) &&
			this.forbidsImpersonation(targets)
		) {
			throw new ForbiddenException(AUTH_ERROR.IMPERSONATION_FORBIDDEN);
		}
		this.assertTrustedSessionOrigin(request);
		assertOrganizationContextKept(request, result);
		await this.assertOrganizationPermissions(context, result.user);
		return true;
	}

	private forbidsImpersonation(targets: ReflectionTargets): boolean {
		if (
			this.reflector.getAllAndOverride<boolean>(
				FORBID_IMPERSONATION_KEY,
				targets
			)
		) {
			return true;
		}
		const required = this.reflector.getAllAndOverride(
			RequiredOrganizationPermissions,
			targets
		);
		const requiredAny = this.reflector.getAllAndOverride(
			RequiredAnyOrganizationPermissions,
			targets
		);
		return (
			(required !== undefined &&
				permissionPairs(required).some(isImpersonationForbidden)) ||
			(requiredAny !== undefined &&
				permissionPairs(requiredAny).every(isImpersonationForbidden))
		);
	}

	private async assertOrganizationPermissions(
		context: ExecutionContext,
		user: AuthenticationResult['user']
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
		await this.organizations.assertActive(user.organizationId);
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

	private assertTrustedSessionOrigin(request: Request): void {
		if (
			request.authMethod !== AuthMethod.SESSION ||
			SAFE_HTTP_METHODS.has(request.method.toUpperCase())
		) {
			return;
		}
		const origin = request.get(ORIGIN_HEADER);
		if (!origin) {
			const fetchSite = request.get(FETCH_SITE_HEADER);
			if (fetchSite !== undefined && !ORIGINLESS_FETCH_SITES.has(fetchSite)) {
				throw new ForbiddenException(
					apiError(
						AuthErrorCode.CROSS_SITE_REQUEST_DENIED,
						'Session cookies cannot be used from another site. Use the Snapflow dashboard, or call the API with an API key.'
					)
				);
			}
			return;
		}
		const trustedOrigins = new Set(this.configService.get('trustedWebOrigins'));
		if (!trustedOrigins.has(origin)) {
			throw new ForbiddenException(
				apiError(
					AuthErrorCode.UNTRUSTED_ORIGIN,
					'Requests from this origin are not allowed. Use the Snapflow dashboard, or call the API with an API key.'
				)
			);
		}
	}
}

function assertFreshSession(result: AuthenticationResult): void {
	if (
		result.method !== AuthMethod.SESSION ||
		!isFresh(result.authSession.session.createdAt)
	) {
		throw new ForbiddenException(AUTH_ERROR.FRESH_SESSION_REQUIRED);
	}
	if (isImpersonatedSession(result.user.credential)) {
		throw new ForbiddenException(AUTH_ERROR.IMPERSONATION_FORBIDDEN);
	}
}

function isImpersonationForbidden(pair: PermissionPair): boolean {
	return grantsPermission(IMPERSONATION_FORBIDDEN_PERMISSIONS, pair);
}

function isFresh(createdAt: Date): boolean {
	return (
		millisecondsBetween(new Date(createdAt), new Date()) <
		SESSION_FRESH_AGE_MILLISECONDS
	);
}

function assertOrganizationContextKept(
	request: Request,
	result: AuthenticationResult
): void {
	if (result.method !== AuthMethod.SESSION) return;
	assertOrganizationContext(
		request.headers[ORGANIZATION_CONTEXT_HEADER],
		result.user.organizationId
	);
	if (
		result.activeOrganizationReset &&
		!SAFE_HTTP_METHODS.has(request.method.toUpperCase())
	) {
		throw new ConflictException(ORGANIZATION_ERROR.CONTEXT_CHANGED);
	}
}
