/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { HttpStatus, Logger } from '@nestjs/common';
import {
	apiKeyNameSchema,
	passkeyNameSchema,
} from '@snapflow/schemas/auth/constants/identity.constants';
import type { BetterAuthOptions } from 'better-auth';
import {
	APIError,
	createAuthMiddleware,
	freshSessionMiddleware,
	getSessionFromCtx,
} from 'better-auth/api';
import type { AuditService } from '../../../audit/services/audit.service';
import { RETRY_AFTER_HEADER } from '../../../common/constants/header.constants';
import {
	classifyException,
	isTransientInfrastructureError,
} from '../../../common/utils/error/classify-exception.util';
import { apiErrorBody } from '../../../common/utils/error/http-exception-response.util';
import { stringField } from '../../../common/utils/string-field.util';
import {
	guardOrganizationRequest,
	handleOrganizationResponse,
	type OrganizationAuthHookDependencies,
} from '../../../organization/better-auth/organization-auth-hooks';
import {
	assertImpersonationGranted,
	recordImpersonationStarted,
	type SupportAccessHookDependencies,
} from '../../../support-access/better-auth/support-access-hooks';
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
	PENDING_SECOND_FACTOR_AUTH_PATHS,
	SECOND_FACTOR_STEP_UP_PATHS,
} from '../../constants/auth-paths.constants';
import { ApiKeyRevokedEvent } from '../../events/api-key-revoked.event';
import { parseIdentityField } from '../../utils/identity-field.util';
import { awaitsSecondFactor } from '../../utils/second-factor.util';
import {
	type AccountDeletionDependencies,
	assertAccountDeletable,
} from '../account/account-deletion';
import { assertSignUpEmailPermanent } from '../account/disposable-email';
import {
	assertNewEmailPermanent,
	authorizeEmailChangeRequest,
	type EmailChangeDependencies,
	notifyPreviousEmail,
} from '../account/email-change';
import {
	assertPasskeyRemovable,
	type PasskeyRemovalDependencies,
} from '../account/passkey-removal';
import { assertSanctionedPersonAdmitted } from '../account/sanctioned-person';
import {
	assertSecondFactorNotLocked,
	clearSecondFactorFailures,
	recordSecondFactorFailure,
} from '../account/second-factor-lockout';
import {
	answerUnadmittedCodeRequest,
	type UserAccessDependencies,
} from '../account/user-access';
import { assertOneTimeCodeDelivered } from '../email/one-time-code-sender';
import { SECOND_FACTOR_VERIFIED_AT_FIELD } from '../schema/additional-fields';
import { auditAuthRequest } from './auth-audit.hook';
import {
	type AuthMiddlewareContext,
	type AuthSession,
	resolveRequestSession,
} from './request-session';
import { hasSessionSecondFactor } from './session-second-factor';

const PASSKEY_NAMING_PATHS: ReadonlySet<string> = new Set([
	AUTH_PATH.PASSKEY_UPDATE,
	AUTH_PATH.PASSKEY_VERIFY_REGISTRATION,
]);

const SET_COOKIE_HEADER = 'set-cookie';

const authRequestLogger = new Logger('AuthRequest');

export interface AuthHookDependencies
	extends OrganizationAuthHookDependencies,
		PasskeyRemovalDependencies,
		AccountDeletionDependencies,
		EmailChangeDependencies,
		SupportAccessHookDependencies,
		UserAccessDependencies {
	auditService: Pick<AuditService, 'createCompletedLog'>;
}

export function createAuthHooks(
	dependencies: AuthHookDependencies
): NonNullable<BetterAuthOptions['hooks']> {
	return {
		before: createAuthMiddleware(async (context) => {
			if (!context.request) return;
			await assertSessionAdmitted(context);
			await assertSanctionedPersonAdmitted(context, dependencies);
			if (FRESH_SESSION_AUTH_PATHS.has(context.path)) {
				await freshSessionMiddleware(context);
			}
			await guardRequestPath(context, dependencies);
			if (context.path === AUTH_PATH.REVOKE_SESSION) {
				return resolveRevokedSessionHandle(context);
			}
			if (context.path === AUTH_PATH.EMAIL_OTP_SEND) {
				return answerUnadmittedCodeRequest(dependencies, context);
			}
			if (context.path === AUTH_PATH.EMAIL_OTP_REQUEST_EMAIL_CHANGE) {
				return authorizeEmailChangeRequest(context, dependencies);
			}
		}),
		after: createAuthMiddleware(async (context) => {
			const returned = context.context.returned;
			keepNewerSessionCookie(context);
			if (returned instanceof APIError) {
				logServerError(context.path, returned);
				await settleSecondFactorStepUp(context, returned);
				return transientFailureResponse(context, returned);
			}
			assertOneTimeCodeDelivered(context.request);
			await settleSecondFactorStepUp(context);
			const apiKeyId = disabledApiKeyId(context);
			if (apiKeyId) {
				await dependencies.eventEmitter.emitAsync(
					AuthEvents.API_KEY_REVOKED,
					new ApiKeyRevokedEvent(apiKeyId)
				);
			}
			if (context.path.startsWith(AUTH_PATH.ORGANIZATION_PREFIX)) {
				await handleOrganizationResponse(context, dependencies);
			}
			await auditAuthRequest(dependencies.auditService, context);
			if (context.path === AUTH_PATH.ADMIN_IMPERSONATE_USER) {
				await recordImpersonationStarted(context, dependencies);
			}
			if (context.path === AUTH_PATH.EMAIL_OTP_CHANGE_EMAIL) {
				await notifyPreviousEmail(context, dependencies);
			}
			if (context.path === AUTH_PATH.LIST_SESSIONS) {
				return ownSessions(context);
			}
		}),
	};
}

function keepNewerSessionCookie({
	context,
	path,
}: AuthMiddlewareContext): void {
	if (context.session) return;
	if (path === AUTH_PATH.GET_SESSION || context.returned instanceof APIError) {
		context.responseHeaders?.delete(SET_COOKIE_HEADER);
	}
}

async function guardRequestPath(
	context: AuthMiddlewareContext,
	dependencies: AuthHookDependencies
): Promise<void> {
	if (SECOND_FACTOR_STEP_UP_PATHS.has(context.path)) {
		const session = await resolveRequestSession(context);
		if (session) {
			await assertSecondFactorNotLocked(
				context.context.adapter,
				session.user.id
			);
		}
	}
	if (context.path.startsWith(AUTH_PATH.ADMIN_PREFIX)) {
		await guardAdminRequest(context, dependencies);
	}
	if (context.path === AUTH_PATH.EMAIL_OTP_SEND) {
		await assertSignUpEmailPermanent(context);
	}
	if (context.path === AUTH_PATH.EMAIL_OTP_CHANGE_EMAIL) {
		assertNewEmailPermanent(context);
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

async function assertSessionAdmitted(
	context: AuthMiddlewareContext
): Promise<void> {
	const impersonationAllowed = IMPERSONATION_ALLOWED_AUTH_PATHS.has(
		context.path
	);
	const pendingSecondFactorAllowed = PENDING_SECOND_FACTOR_AUTH_PATHS.has(
		context.path
	);
	if (impersonationAllowed && pendingSecondFactorAllowed) return;
	const session = await resolveRequestSession(context);
	if (!session) return;
	if (!impersonationAllowed && session.session.impersonatedBy) {
		throw APIError.from('FORBIDDEN', AUTH_ERROR.IMPERSONATION_FORBIDDEN);
	}
	if (!pendingSecondFactorAllowed && awaitsSecondFactor(session)) {
		throw APIError.from('FORBIDDEN', AUTH_ERROR.SECOND_FACTOR_REQUIRED);
	}
}

interface SessionHandle {
	id: string;
	token: string;
	impersonatedBy?: unknown;
}

function isSessionHandle(value: unknown): value is SessionHandle {
	return (
		typeof value === 'object' &&
		value !== null &&
		typeof Reflect.get(value, 'id') === 'string' &&
		typeof Reflect.get(value, 'token') === 'string'
	);
}

function ownSessions(context: AuthMiddlewareContext) {
	const listed: unknown = context.context.returned;
	if (!Array.isArray(listed)) return;
	const ownToken = context.context.session?.session.token;
	return context.json(
		listed.flatMap((session: unknown) => {
			if (!isSessionHandle(session) || session.token === ownToken) {
				return [session];
			}
			return session.impersonatedBy ? [] : [{ ...session, token: session.id }];
		})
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
	const name: unknown = context.body?.name;
	if (name === undefined) return;
	parseIdentityField(apiKeyNameSchema, name, AUTH_ERROR.API_KEY_NAME_INVALID);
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
	dependencies: AccountDeletionDependencies & SupportAccessHookDependencies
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
	if (context.path === AUTH_PATH.ADMIN_IMPERSONATE_USER) {
		await assertImpersonationGranted(context, dependencies);
	}
}

async function assertAdminSecondFactor(
	context: AuthMiddlewareContext,
	session: AuthSession
): Promise<void> {
	if (await hasSessionSecondFactor(context, session)) return;
	throw APIError.from('FORBIDDEN', {
		code: ADMIN_MFA_REQUIRED_CODE,
		message: ADMIN_MFA_REQUIRED_MESSAGE,
	});
}

async function settleSecondFactorStepUp(
	context: AuthMiddlewareContext,
	failure?: APIError
): Promise<void> {
	if (!SECOND_FACTOR_STEP_UP_PATHS.has(context.path)) return;
	const { adapter, session } = context.context;
	if (failure) {
		if (session) {
			await recordSecondFactorFailure(adapter, session.user.id, failure);
		}
		return;
	}
	await markSecondFactorVerified(context);
	if (session) await clearSecondFactorFailures(adapter, session.user.id);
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

function disabledApiKeyId(context: AuthMiddlewareContext): string | null {
	return context.path === AUTH_PATH.API_KEY_UPDATE &&
		context.body?.enabled === false
		? stringField(context.body, 'keyId')
		: null;
}
