/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { MikroORM } from '@mikro-orm/postgresql';
import type { EventEmitter2 } from '@nestjs/event-emitter';
import { userNameSchema } from '@snapflow/schemas/auth/constants/identity.constants';
import type { BetterAuthOptions } from 'better-auth';
import { finalizeDeletedAccount } from '../../../account-closure/queries/account-closure.query';
import { softDeleteOrganizationLocked } from '../../../organization/better-auth/organization-deletion';
import type { OrganizationService } from '../../../organization/services/organization.service';
import type { OrganizationSuspensionService } from '../../../organization/services/organization-suspension.service';
import type { PersonalOrganizationService } from '../../../organization/services/personal-organization.service';
import { UserEvents } from '../../../user/constants/user-events.constants';
import { UserAccessStatus } from '../../../user/enums/user-access-status.enum';
import { UserBannedEvent } from '../../../user/events/user-banned.event';
import type { UserService } from '../../../user/services/user.service';
import { isBanActive } from '../../../user/utils/user-ban.util';
import { AUTH_ERROR } from '../../constants/auth-errors.constants';
import { AuthEvents } from '../../constants/auth-events.constants';
import { AUTH_PATH } from '../../constants/auth-paths.constants';
import { SessionRevokedEvent } from '../../events/session-revoked.event';
import { parseIdentityField } from '../../utils/identity-field.util';
import {
	type AccountDeletionDependencies,
	assertNoAccountLiveResources,
} from '../account/account-deletion';
import { assertPermanentEmail } from '../account/disposable-email';
import { withoutOAuthTokens } from '../account/oauth-tokens';
import { releaseRestrictedEvidenceOnDemotion } from '../account/restricted-evidence';
import {
	assertSignInRegionAllowed,
	assertSignUpRegionAllowed,
	recordSignInCountry,
	type SanctionedRegionDependencies,
} from '../account/sanctioned-region';
import {
	assertSessionAccess,
	signupAccessStatus,
	type UserAccessDependencies,
} from '../account/user-access';
import {
	ACCESS_STATUS_FIELD,
	SECOND_FACTOR_VERIFIED_AT_FIELD,
} from '../schema/additional-fields';

export interface AuthDatabaseHookDependencies
	extends SanctionedRegionDependencies,
		UserAccessDependencies,
		AccountDeletionDependencies {
	eventEmitter: EventEmitter2;
	orm: MikroORM;
	organizations: Pick<
		OrganizationService,
		'resolveInitialActiveOrganizationId'
	>;
	personalOrganizations: Pick<
		PersonalOrganizationService,
		'ensure' | 'find' | 'liftEmailVerificationSuspension'
	>;
	suspensions: Pick<OrganizationSuspensionService, 'liftOwnerBanSuspensions'>;
	userService: UserService;
}

export function createAuthDatabaseHooks({
	eventEmitter,
	geoIp,
	orm,
	organizations,
	ownership,
	personalOrganizations,
	suspensions,
	userAccess,
	userService,
}: AuthDatabaseHookDependencies): NonNullable<
	BetterAuthOptions['databaseHooks']
> {
	return {
		account: {
			create: {
				before: async (account) => ({ data: withoutOAuthTokens(account) }),
			},
			update: {
				before: async (account) => ({ data: withoutOAuthTokens(account) }),
			},
		},
		session: {
			create: {
				before: async (session, context) => {
					await assertSessionAccess({ userAccess }, session.userId, context);
					if (!session.impersonatedBy) {
						await assertSignInRegionAllowed(
							{ eventEmitter, geoIp },
							session.userId,
							context?.headers
						);
					}
					return {
						data: {
							...session,
							activeOrganizationId:
								await organizations.resolveInitialActiveOrganizationId(
									session.userId
								),
							...(context?.path === AUTH_PATH.PASSKEY_VERIFY_AUTHENTICATION && {
								[SECOND_FACTOR_VERIFIED_AT_FIELD]: new Date(),
							}),
						},
					};
				},
				after: async (session, context) => {
					if (session.impersonatedBy) return;
					await userService.recordLogin(session.userId);
					await recordSignInCountry(
						{ eventEmitter, geoIp },
						session.userId,
						context?.headers
					);
				},
			},
			update: {
				before: async (data, context) => {
					const current = context?.context.session?.session;
					if (!data.expiresAt || !current?.impersonatedBy) return;
					return { data: { ...data, expiresAt: current.expiresAt } };
				},
			},
			delete: {
				after: async (session) => {
					await eventEmitter.emitAsync(
						AuthEvents.SESSION_REVOKED,
						new SessionRevokedEvent(session.id)
					);
				},
			},
		},
		user: {
			create: {
				before: async (user, context) => {
					assertSignUpRegionAllowed({ geoIp }, context?.headers);
					assertPermanentEmail(user.email);
					return {
						data: {
							...user,
							...(context?.body?.name === undefined || user.name === ''
								? {}
								: { name: validUserName(user.name) }),
							[ACCESS_STATUS_FIELD]: await signupAccessStatus(
								{ userAccess },
								user.email,
								isSelfServiceSignup(context?.path)
							),
						},
					};
				},
				after: async (user, context) => {
					if (user[ACCESS_STATUS_FIELD] === UserAccessStatus.PENDING) {
						await userAccess.notifyWaitlisted(user);
					}
					await personalOrganizations.ensure(user.id);
					if (isSelfServiceSignup(context?.path)) {
						await recordSignInCountry(
							{ eventEmitter, geoIp },
							user.id,
							context?.headers
						);
					}
				},
			},
			update: {
				before: async (data, context) => {
					await releaseRestrictedEvidenceOnDemotion(
						{ userService },
						data.role,
						context?.body?.userId
					);
					return {
						data: {
							...data,
							...(data.name === undefined
								? {}
								: { name: validUserName(data.name) }),
							...(typeof data.banned === 'boolean' && {
								bannedAt: data.banned ? new Date() : null,
							}),
						},
					};
				},
				after: async (user) => {
					if (user.emailVerified) {
						await personalOrganizations.liftEmailVerificationSuspension(
							user.id
						);
					}
					const ban = toBanState(user);
					if (isBanActive(ban)) {
						await eventEmitter.emitAsync(
							UserEvents.BANNED,
							new UserBannedEvent(user.id, ban.banExpires)
						);
						return;
					}
					await suspensions.liftOwnerBanSuspensions(user.id);
				},
			},
			delete: {
				before: async (user, context) => {
					if (!context) return;
					const personal = await personalOrganizations.find(user.id);
					if (!personal) return;
					await softDeleteOrganizationLocked(
						{ entityManager: orm.em.fork(), eventEmitter, ownership },
						context.context,
						personal.id,
						assertNoAccountLiveResources
					);
				},
				after: async (user) => {
					await finalizeDeletedAccount(orm.em.fork(), user.id);
					userService.notifyAuthenticationDeleted(user.id);
				},
			},
		},
	};
}

function validUserName(name: unknown): string {
	return parseIdentityField(userNameSchema, name, AUTH_ERROR.USER_NAME_INVALID);
}

function isSelfServiceSignup(path: string | undefined): boolean {
	return path !== undefined && !path.startsWith(AUTH_PATH.ADMIN_PREFIX);
}

function toBanState(user: Record<string, unknown>): {
	banned: boolean;
	banExpires: Date | null;
} {
	const banExpires = user.banExpires;
	return {
		banned: user.banned === true,
		banExpires: banExpires ? new Date(String(banExpires)) : null,
	};
}
