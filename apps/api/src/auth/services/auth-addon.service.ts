/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { IncomingHttpHeaders } from 'node:http';
import { EntityManager } from '@mikro-orm/postgresql';
import {
	ForbiddenException,
	Injectable,
	Logger,
	UnauthorizedException,
} from '@nestjs/common';
import { parseOrganizationRoles } from '@snapflow/organization-access';
import { fromNodeHeaders } from 'better-auth/node';
import type { Request } from 'express';
import {
	AUTH_CREDENTIAL_TYPES,
	type AuthCredential,
	type OrganizationAuthContext,
} from '../../common/types/organization-auth-context.types';
import { PLATFORM_PRINCIPAL_TYPE } from '../../common/types/platform-principal.types';
import { apiError } from '../../common/utils/error/api-error.util';
import { LegalAcceptanceKind } from '../../legal/enums/legal-acceptance-kind.enum';
import { latestUserAcceptance } from '../../legal/queries/legal-acceptance.query';
import type { Member } from '../../organization/entities/member.entity';
import { OrganizationService } from '../../organization/services/organization.service';
import { toCredentialPermissions } from '../../organization/utils/organization-permissions.util';
import {
	grantedImpersonation,
	impersonationCoverage,
} from '../../support-access/queries/impersonation-grant.query';
import type { User } from '../../user/entities/user.entity';
import { SystemRole } from '../../user/enums/system-role.enum';
import { UserService } from '../../user/services/user.service';
import { isBanActive } from '../../user/utils/user-ban.util';
import type { Auth } from '../better-auth/better-auth.config';
import { InjectBetterAuth } from '../better-auth/better-auth.provider';
import { API_KEY_CONFIG_ID } from '../constants/api-key.constants';
import { AUTH_ERROR } from '../constants/auth-errors.constants';
import type { AuthMethod } from '../constants/auth-method.constants';
import { AuthErrorCode } from '../enums/auth-error-code.enum';
import {
	isApiKeyToken,
	readCredentialHeaders,
} from '../utils/api-key-header.util';
import {
	apiKeyCreator,
	storedApiKeyPermissions,
} from '../utils/api-key-metadata.util';
import {
	awaitsSecondFactor,
	hasVerifiedSecondFactor,
} from '../utils/second-factor.util';
import { ApiKeyService } from './api-key.service';

export type AuthSessionPayload = Auth['$Infer']['Session'];

export type AuthenticationResult =
	| { user: OrganizationAuthContext; method: 'api-key' }
	| {
			user: OrganizationAuthContext;
			method: 'session';
			authSession: AuthSessionPayload;
			activeOrganizationReset: boolean;
	  };

@Injectable()
export class AuthAddonService {
	private readonly logger = new Logger(AuthAddonService.name);

	constructor(
		@InjectBetterAuth() private readonly auth: Auth,
		private readonly apiKeys: ApiKeyService,
		private readonly userService: UserService,
		private readonly organizations: OrganizationService,
		private readonly entityManager: EntityManager
	) {}

	async authenticate(
		request: Request,
		allowedMethods: readonly AuthMethod[]
	): Promise<AuthenticationResult | null> {
		const methods = new Set(allowedMethods);
		const { apiKeyHeader, bearer } = readCredentialHeaders(
			fromNodeHeaders(request.headers)
		);
		if (apiKeyHeader && bearer) {
			throw new UnauthorizedException(
				apiError(
					AuthErrorCode.MULTIPLE_CREDENTIALS,
					'The request carries both an API key and a bearer token. Send only one of them.'
				)
			);
		}

		const token = apiKeyHeader ?? bearer;
		if (
			methods.has('api-key') &&
			token &&
			(apiKeyHeader || isApiKeyToken(token))
		) {
			return this.validateApiKey(token);
		}
		if (methods.has('session')) {
			return this.getSessionAuthContext(request.headers);
		}
		return null;
	}

	async getAuthSession(
		headers: IncomingHttpHeaders
	): Promise<AuthSessionPayload | null> {
		const session = await this.auth.api.getSession({
			headers: fromNodeHeaders(headers),
		});
		return session?.user ? session : null;
	}

	hasVerifiedSecondFactor(
		authSession: AuthSessionPayload,
		headers: IncomingHttpHeaders
	): Promise<boolean> {
		return hasVerifiedSecondFactor({
			session: authSession.session,
			twoFactorEnabled: authSession.user.twoFactorEnabled,
			countPasskeys: async () =>
				(
					await this.auth.api.listPasskeys({
						headers: fromNodeHeaders(headers),
					})
				).length,
		});
	}

	async authenticateApiKeyToken(
		token: string
	): Promise<OrganizationAuthContext | null> {
		return (await this.validateApiKey(token))?.user ?? null;
	}

	async getSessionAuthContext(
		headers: IncomingHttpHeaders
	): Promise<Extract<AuthenticationResult, { method: 'session' }> | null> {
		const authSession = await this.getAuthSession(headers);
		if (!authSession) return null;
		if (awaitsSecondFactor(authSession)) {
			throw new ForbiddenException(AUTH_ERROR.SECOND_FACTOR_REQUIRED);
		}
		const { activeOrganizationId, token } = authSession.session;
		const account = await this.userService.findOne(authSession.user.id);
		if (
			!account ||
			(authSession.session.impersonatedBy &&
				!(await this.supportAccessGranted(account.id)))
		) {
			await this.revokeSession(token);
			return null;
		}
		const membership = await this.organizations.resolveMembership(
			authSession.user.id,
			activeOrganizationId
		);
		if (membership.organizationId !== activeOrganizationId) {
			const { internalAdapter } = await this.auth.$context;
			await internalAdapter.updateSession(token, {
				activeOrganizationId: membership.organizationId,
			});
		}
		const user = await this.createOrganizationAuthContext(account, membership, {
			type: AUTH_CREDENTIAL_TYPES.SESSION,
			id: authSession.session.id,
			impersonatedBy: authSession.session.impersonatedBy ?? null,
		});
		return user
			? {
					method: 'session',
					authSession,
					user,
					activeOrganizationReset:
						Boolean(activeOrganizationId) &&
						membership.organizationId !== activeOrganizationId,
				}
			: null;
	}

	private async validateApiKey(
		token: string
	): Promise<AuthenticationResult | null> {
		const verification = await this.apiKeys.verify(
			token,
			API_KEY_CONFIG_ID.DEFAULT
		);
		if (!verification.valid) return null;

		const { key } = verification;
		const creatorId = apiKeyCreator(key.metadata);
		const membership = creatorId
			? await this.organizations.findMembership(key.referenceId, creatorId)
			: null;
		if (!membership) return null;

		const user = await this.createOrganizationAuthContext(
			await this.userService.findOne(membership.userId),
			membership,
			{
				type: AUTH_CREDENTIAL_TYPES.API_KEY,
				id: key.id,
				name: key.name ?? key.start ?? key.id,
				permissions: toCredentialPermissions(
					storedApiKeyPermissions(key.permissions)
				),
				projectIds: key.projectIds,
			}
		);
		return user ? { method: 'api-key', user } : null;
	}

	private async supportAccessGranted(userId: string): Promise<boolean> {
		const coverage = await impersonationCoverage(
			this.entityManager.fork(),
			userId
		);
		return grantedImpersonation(coverage) !== null;
	}

	private async revokeSession(token: string): Promise<void> {
		const { internalAdapter } = await this.auth.$context;
		await internalAdapter.deleteSession(token);
	}

	private async createOrganizationAuthContext(
		user: User | null,
		membership: Pick<Member, 'id' | 'organizationId' | 'role'>,
		credential: AuthCredential
	): Promise<OrganizationAuthContext | null> {
		if (!user || isBanActive(user)) return null;
		if (!isSystemRole(user)) {
			this.logger.error(
				`Credential ${credential.id} belongs to a user with an invalid system role`
			);
			return null;
		}
		return {
			role: user.role,
			principal: {
				type: PLATFORM_PRINCIPAL_TYPE.HUMAN,
				id: user.id,
				email: user.email,
				displayName: user.name,
				systemRole: user.role,
			},
			userId: user.id,
			email: user.email,
			organizationId: membership.organizationId,
			memberId: membership.id,
			memberRoles: parseOrganizationRoles(membership.role),
			credential,
			acceptedTermsVersion:
				(
					await latestUserAcceptance(
						this.entityManager.fork(),
						user.id,
						LegalAcceptanceKind.TERMS
					)
				)?.version ?? null,
		};
	}
}

function isSystemRole(user: Pick<User, 'role'>): boolean {
	return Object.values(SystemRole).includes(user.role);
}
