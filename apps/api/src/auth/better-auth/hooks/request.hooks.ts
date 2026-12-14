/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { HttpStatus, Logger } from '@nestjs/common';
import { passkeyNameSchema } from '@snapflow/schemas/auth/constants/identity.constants';
import type { BetterAuthOptions } from 'better-auth';
import {
	APIError,
	createAuthMiddleware,
	freshSessionMiddleware,
	getSessionFromCtx,
} from 'better-auth/api';
import { RETRY_AFTER_HEADER } from '../../../common/constants/header.constants';
import {
	classifyException,
	isTransientInfrastructureError,
} from '../../../common/utils/error/classify-exception.util';
import { apiErrorBody } from '../../../common/utils/error/http-exception-response.util';
import { TRANSIENT_DATABASE_RETRY_AFTER_SECONDS } from '../../../infra/database/constants/transaction-retry.constants';
import {
	guardOrganizationRequest,
	handleOrganizationResponse,
	type OrganizationAuthHookDependencies,
} from '../../../organization/better-auth/organization-auth-hooks';
import {
	ADMIN_MFA_REQUIRED_CODE,
	ADMIN_MFA_REQUIRED_MESSAGE,
} from '../../../user/constants/admin-access.constants';
import { SystemRole } from '../../../user/enums/system-role.enum';
import { API_KEY_CONFIG_ID } from '../../constants/api-key.constants';
import { AUTH_ERROR } from '../../constants/auth-errors.constants';
import { AuthEvents } from '../../constants/auth-events.constants';
import {
	AUTH_PATH,
	FRESH_SESSION_AUTH_PATHS,
	IMPERSONATION_ALLOWED_AUTH_PATHS,
	SECOND_FACTOR_STEP_UP_PATHS,
} from '../../constants/auth-paths.constants';
import { ApiKeyRevokedEvent } from '../../events/api-key-revoked.event';
import { parseIdentityField } from '../../utils/identity-field.util';
import { hasVerifiedSecondFactor } from '../../utils/second-factor.util';
import {
	type AccountDeletionDependencies,
	assertAccountDeletable,
} from '../account/account-deletion';
import { assertSignUpEmailPermanent } from '../account/disposable-email';
import {
	assertPasskeyRemovable,
	type PasskeyRemovalDependencies,
} from '../account/passkey-removal';
import { SECOND_FACTOR_VERIFIED_AT_FIELD } from '../schema/additional-fields';
import {
	type AuthMiddlewareContext,
	type AuthSession,
	resolveRequestSession,
} from './request-session';

const PASSKEY_MODEL = 'passkey';
const PASSKEY_NAMING_PATHS: ReadonlySet<string> = new Set([
	AUTH_PATH.PASSKEY_UPDATE,
	AUTH_PATH.PASSKEY_VERIFY_REGISTRATION,
]);

const authRequestLogger = new Logger('AuthRequest');

export interface AuthHookDependencies
	extends OrganizationAuthHookDependencies,
		PasskeyRemovalDependencies,
		AccountDeletionDependencies {}

export function createAuthHooks(
	dependencies: AuthHookDependencies
): NonNullable<BetterAuthOptions['hooks']> {
	return {
		before: createAuthMiddleware(async (context) => {
			if (!context.request) return;
			await assertImpersonationAllowed(context);
			if (FRESH_SESSION_AUTH_PATHS.has(context.path)) {
				await freshSessionMiddleware(context);
			}
			await guardRequestPath(context, dependencies);
			if (context.path === AUTH_PATH.REVOKE_SESSION) {
				return resolveRevokedSessionHandle(context);
			}
		}),
		after: createAuthMiddleware(async (context) => {
			const returned = context.context.returned;
			if (returned instanceof APIError) {
				logServerError(context.path, returned);
				if (
					context.path === AUTH_PATH.API_KEY_DELETE &&
					returned.statusCode === HttpStatus.INTERNAL_SERVER_ERROR
				) {
					return Response.json(AUTH_ERROR.API_KEY_DELETE_BUSY, {
						status: HttpStatus.SERVICE_UNAVAILABLE,
						headers: {
							[RETRY_AFTER_HEADER]: String(
								TRANSIENT_DATABASE_RETRY_AFTER_SECONDS
							),
						},
					});
				}
				return transientFailureResponse(context, returned);
			}
			if (SECOND_FACTOR_STEP_UP_PATHS.has(context.path)) {
				await markSecondFactorVerified(context);
			}
			const apiKeyId = revokedApiKeyId(context);
			if (apiKeyId) {
				await dependencies.eventEmitter.emitAsync(
					AuthEvents.API_KEY_REVOKED,
					new ApiKeyRevokedEvent(apiKeyId)
				);
			}
			if (context.path.startsWith(AUTH_PATH.ORGANIZATION_PREFIX)) {
				await handleOrganizationResponse(context, dependencies);
			}
			if (context.path === AUTH_PATH.LIST_SESSIONS) {
				return withoutForeignSessionTokens(context);
			}
		}),
	};
}

async function guardRequestPath(
	context: AuthMiddlewareContext,
	dependencies: AuthHookDependencies
): Promise<void> {
	if (context.path.startsWith(AUTH_PATH.ADMIN_PREFIX)) {
		await guardAdminRequest(context, dependencies);
	}
	if (context.path === AUTH_PATH.EMAIL_OTP_SEND) {
		await assertSignUpEmailPermanent(context);
	}
	if (context.path === AUTH_PATH.PASSKEY_DELETE) {
		await guardPasskeyRemoval(context, dependencies);
	}
	if (PASSKEY_NAMING_PATHS.has(context.path)) {
		assertPasskeyNameValid(context);
	}
	if (context.path === AUTH_PATH.API_KEY_UPDATE) {
		assertApiKeyUpdateAllowed(context);
	}
	if (context.path.startsWith(AUTH_PATH.ORGANIZATION_PREFIX)) {
		await guardOrganizationRequest(context, dependencies);
	}
}

function assertPasskeyNameValid(context: AuthMiddlewareContext): void {
	const name: unknown = context.body?.name;
	if (name === undefined) return;
	parseIdentityField(passkeyNameSchema, name, AUTH_ERROR.PASSKEY_NAME_INVALID);
}

async function assertImpersonationAllowed(
	context: AuthMiddlewareContext
): Promise<void> {
	if (IMPERSONATION_ALLOWED_AUTH_PATHS.has(context.path)) return;
	const session = await resolveRequestSession(context);
	if (session?.session.impersonatedBy) {
		throw APIError.from('FORBIDDEN', AUTH_ERROR.IMPERSONATION_FORBIDDEN);
	}
}

interface SessionHandle {
	id: string;
	token: string;
}

function isSessionHandle(value: unknown): value is SessionHandle {
	return (
		typeof value === 'object' &&
		value !== null &&
		typeof Reflect.get(value, 'id') === 'string' &&
		typeof Reflect.get(value, 'token') === 'string'
	);
}

function withoutForeignSessionTokens(context: AuthMiddlewareContext) {
	const listed: unknown = context.context.returned;
	if (!Array.isArray(listed)) return;
	const ownToken = context.context.session?.session.token;
	return context.json(
		listed.map((session: unknown) =>
			isSessionHandle(session) && session.token !== ownToken
				? { ...session, token: session.id }
				: session
		)
	);
}

async function resolveRevokedSessionHandle(context: AuthMiddlewareContext) {
	const handle: unknown = context.body?.token;
	if (typeof handle !== 'string') return;
	const session = await resolveRequestSession(context);
	if (!session) return;
	const owned = await context.context.internalAdapter.listSessions(
		session.user.id
	);
	const target = owned.find(({ id }) => id === handle);
	return target
		? { context: { body: { ...context.body, token: target.token } } }
		: undefined;
}

function assertApiKeyUpdateAllowed(context: AuthMiddlewareContext): void {
	if (context.body?.configId === API_KEY_CONFIG_ID.MACHINE_ENROLLMENT) {
		throw APIError.from(
			'BAD_REQUEST',
			AUTH_ERROR.MACHINE_ENROLLMENT_KEY_UPDATE_UNSUPPORTED
		);
	}
	if (context.body?.metadata !== undefined) {
		throw APIError.from('BAD_REQUEST', AUTH_ERROR.API_KEY_METADATA_SERVER_ONLY);
	}
}

async function guardPasskeyRemoval(
	context: AuthMiddlewareContext,
	dependencies: PasskeyRemovalDependencies
): Promise<void> {
	const session = await resolveRequestSession(context);
	if (!session) return;
	await assertPasskeyRemovable(dependencies, session.user.id, context.body?.id);
}

async function guardAdminRequest(
	context: AuthMiddlewareContext,
	dependencies: AccountDeletionDependencies
): Promise<void> {
	const session = await resolveRequestSession(context);
	if (!session || Reflect.get(session.user, 'role') !== SystemRole.ADMIN) {
		return;
	}
	await assertAdminSecondFactor(context, session);
	const targetUserId: unknown = context.body?.userId;
	if (
		context.path === AUTH_PATH.ADMIN_REMOVE_USER &&
		typeof targetUserId === 'string'
	) {
		await assertAccountDeletable(dependencies, targetUserId);
	}
}

async function assertAdminSecondFactor(
	context: AuthMiddlewareContext,
	session: AuthSession
): Promise<void> {
	const verified = await hasVerifiedSecondFactor({
		session: session.session,
		twoFactorEnabled: Reflect.get(session.user, 'twoFactorEnabled'),
		countPasskeys: () =>
			context.context.adapter.count({
				model: PASSKEY_MODEL,
				where: [{ field: 'userId', value: session.user.id }],
			}),
	});
	if (verified) return;
	throw APIError.from('FORBIDDEN', {
		code: ADMIN_MFA_REQUIRED_CODE,
		message: ADMIN_MFA_REQUIRED_MESSAGE,
	});
}

async function markSecondFactorVerified(
	context: AuthMiddlewareContext
): Promise<void> {
	const verified =
		context.context.newSession ?? (await getSessionFromCtx(context));
	if (!verified) return;
	await context.context.internalAdapter.updateSession(verified.session.token, {
		[SECOND_FACTOR_VERIFIED_AT_FIELD]: new Date(),
	});
}

function logServerError(path: string, error: APIError): void {
	if (error.statusCode < HttpStatus.INTERNAL_SERVER_ERROR) return;
	authRequestLogger.error(
		`Auth endpoint ${path} failed with ${error.statusCode}: ${error.message}`,
		error.stack
	);
}

function transientFailureResponse(
	context: AuthMiddlewareContext,
	error: APIError
): Response | undefined {
	if (
		error.statusCode < HttpStatus.INTERNAL_SERVER_ERROR ||
		!isTransientInfrastructureError(error.cause)
	) {
		return undefined;
	}
	const classified = classifyException(error);
	const requestUrl = context.request ? new URL(context.request.url) : null;
	const path = requestUrl
		? `${requestUrl.pathname}${requestUrl.search}`
		: context.path;
	return Response.json(
		apiErrorBody(path, classified.statusCode, classified.body),
		{
			status: classified.statusCode,
			headers: classified.retryAfterSeconds
				? { [RETRY_AFTER_HEADER]: String(classified.retryAfterSeconds) }
				: undefined,
		}
	);
}

function revokedApiKeyId(context: AuthMiddlewareContext): string | null {
	const keyId: unknown = context.body?.keyId;
	if (typeof keyId !== 'string') return null;
	if (context.path === AUTH_PATH.API_KEY_DELETE) return keyId;
	return context.path === AUTH_PATH.API_KEY_UPDATE &&
		context.body?.enabled === false
		? keyId
		: null;
}
