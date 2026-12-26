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
import type { Request } from 'express';
import { SAFE_HTTP_METHODS } from '../../common/constants/http-method.constants';
import { CommonErrorCode } from '../../common/enums/common-error-code.enum';
import {
	apiError,
	commonApiError,
} from '../../common/utils/error/api-error.util';
import { TypedConfigService } from '../../config/services/typed-config.service';
import {
	evaluatedCredential,
	FailedAuthenticationLimiter,
} from '../../infra/rate-limit/services/failed-authentication-limiter.service';
import { ORGANIZATION_ERROR } from '../../organization/constants/organization-errors.constants';
import {
	ALL_AUTH_METHODS,
	AuthMethod,
} from '../constants/auth-method.constants';
import { PUBLIC_ENDPOINT_KEY } from '../decorators/public-endpoint.decorator';
import { AuthErrorCode } from '../enums/auth-error-code.enum';
import {
	AuthAddonService,
	type AuthenticationResult,
} from '../services/auth-addon.service';
import { assertOrganizationContext } from '../utils/organization-context.util';

const ORIGIN_HEADER = 'origin';
const FETCH_SITE_HEADER = 'sec-fetch-site';
const ORIGINLESS_FETCH_SITES: ReadonlySet<string> = new Set([
	'same-origin',
	'none',
]);

@Injectable()
export class SnapflowAuthGuard implements CanActivate {
	constructor(
		private readonly reflector: Reflector,
		private readonly authAddonService: AuthAddonService,
		private readonly configService: TypedConfigService,
		private readonly failedAuthentication: FailedAuthenticationLimiter
	) {}

	async canActivate(context: ExecutionContext): Promise<boolean> {
		const request = context.switchToHttp().getRequest<Request>();
		const targets = [context.getHandler(), context.getClass()];
		if (this.reflector.getAllAndOverride<boolean>(PUBLIC_ENDPOINT_KEY, targets))
			return true;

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
		request.user = result.user;
		request.authMethod = result.method;
		request.authSession =
			result.method === AuthMethod.SESSION ? result.authSession : undefined;
		this.assertTrustedSessionOrigin(request);
		assertOrganizationContextKept(request, result);
		return true;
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
