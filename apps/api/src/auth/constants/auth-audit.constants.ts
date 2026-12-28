/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import { stringField } from '../../common/utils/string-field.util';
import type { AuthSession } from '../better-auth/hooks/request-session';
import { AUTH_PATH } from './auth-paths.constants';

export interface AuthAuditRequest {
	body: unknown;
	returned: unknown;
	session: AuthSession;
}

type AuthAuditReader = (request: AuthAuditRequest) => string | null;

export interface AuthAuditRule {
	action: AuditAction;
	targetType: AuditTarget;
	targetId: AuthAuditReader;
	organizationId?: AuthAuditReader;
	actor?: (request: AuthAuditRequest) => unknown;
	applies?: (request: AuthAuditRequest) => boolean;
	bodyFields?: readonly string[];
}

const ACTIVE_ORGANIZATION_FIELD = 'activeOrganizationId';

const fromBody =
	(...path: string[]): AuthAuditReader =>
	({ body }) =>
		stringField(body, ...path);

const fromResult =
	(...path: string[]): AuthAuditReader =>
	({ returned }) =>
		stringField(returned, ...path);

const ownUser: AuthAuditReader = ({ session }) => session.user.id;

const requestedOrganization: AuthAuditReader = ({ body, session }) =>
	stringField(body, 'organizationId') ??
	stringField(session.session, ACTIVE_ORGANIZATION_FIELD);

const platformUser = {
	targetType: AuditTarget.USER,
	targetId: fromBody('userId'),
} as const;

const ownTwoFactor = {
	targetType: AuditTarget.TWO_FACTOR,
	targetId: ownUser,
} as const;

export const AUTH_AUDIT_RULES: Readonly<
	Partial<Record<string, AuthAuditRule>>
> = {
	[AUTH_PATH.ADMIN_IMPERSONATE_USER]: {
		...platformUser,
		action: AuditAction.IMPERSONATE,
	},
	[AUTH_PATH.ADMIN_STOP_IMPERSONATING]: {
		action: AuditAction.STOP_IMPERSONATING,
		targetType: AuditTarget.USER,
		targetId: ownUser,
		actor: ({ returned }) => Reflect.get(Object(returned), 'user'),
	},
	[AUTH_PATH.ADMIN_SET_ROLE]: {
		...platformUser,
		action: AuditAction.UPDATE,
		bodyFields: ['role'],
	},
	[AUTH_PATH.ADMIN_UPDATE_USER]: {
		...platformUser,
		action: AuditAction.UPDATE,
		bodyFields: ['data'],
	},
	[AUTH_PATH.ADMIN_BAN_USER]: {
		...platformUser,
		action: AuditAction.SUSPEND,
		bodyFields: ['banReason', 'banExpiresIn'],
	},
	[AUTH_PATH.ADMIN_UNBAN_USER]: {
		...platformUser,
		action: AuditAction.UNSUSPEND,
	},
	[AUTH_PATH.ADMIN_REMOVE_USER]: {
		...platformUser,
		action: AuditAction.DELETE,
	},
	[AUTH_PATH.ADMIN_REVOKE_USER_SESSION]: {
		action: AuditAction.DELETE,
		targetType: AuditTarget.SESSION,
		targetId: () => null,
	},
	[AUTH_PATH.ADMIN_REVOKE_USER_SESSIONS]: {
		action: AuditAction.DELETE,
		targetType: AuditTarget.SESSION,
		targetId: () => null,
		bodyFields: ['userId'],
	},
	[AUTH_PATH.DELETE_USER]: {
		action: AuditAction.DELETE,
		targetType: AuditTarget.USER,
		targetId: ownUser,
	},
	[AUTH_PATH.EMAIL_OTP_CHANGE_EMAIL]: {
		action: AuditAction.UPDATE,
		targetType: AuditTarget.USER,
		targetId: ownUser,
		bodyFields: ['newEmail'],
	},
	[AUTH_PATH.API_KEY_UPDATE]: {
		action: AuditAction.UPDATE,
		targetType: AuditTarget.API_KEY,
		targetId: fromBody('keyId'),
		organizationId: fromResult('referenceId'),
		bodyFields: ['name', 'enabled', 'expiresIn'],
	},
	[AUTH_PATH.ORGANIZATION_CREATE]: {
		action: AuditAction.CREATE,
		targetType: AuditTarget.ORGANIZATION,
		targetId: fromResult('id'),
		organizationId: fromResult('id'),
		bodyFields: ['name', 'slug'],
	},
	[AUTH_PATH.ORGANIZATION_UPDATE]: {
		action: AuditAction.UPDATE,
		targetType: AuditTarget.ORGANIZATION,
		targetId: requestedOrganization,
		organizationId: requestedOrganization,
		bodyFields: ['data'],
	},
	[AUTH_PATH.ORGANIZATION_LEAVE]: {
		action: AuditAction.DELETE,
		targetType: AuditTarget.MEMBER,
		targetId: fromResult('id'),
		organizationId: requestedOrganization,
	},
	[AUTH_PATH.ORGANIZATION_REMOVE_MEMBER]: {
		action: AuditAction.DELETE,
		targetType: AuditTarget.MEMBER,
		targetId: fromResult('member', 'id'),
		organizationId: requestedOrganization,
	},
	[AUTH_PATH.ORGANIZATION_UPDATE_MEMBER_ROLE]: {
		action: AuditAction.UPDATE,
		targetType: AuditTarget.MEMBER,
		targetId: fromBody('memberId'),
		organizationId: requestedOrganization,
		bodyFields: ['role'],
	},
	[AUTH_PATH.ORGANIZATION_INVITE_MEMBER]: {
		action: AuditAction.CREATE,
		targetType: AuditTarget.INVITATION,
		targetId: fromResult('id'),
		organizationId: requestedOrganization,
		bodyFields: ['email', 'role'],
	},
	[AUTH_PATH.ORGANIZATION_CANCEL_INVITATION]: {
		action: AuditAction.DELETE,
		targetType: AuditTarget.INVITATION,
		targetId: fromBody('invitationId'),
		organizationId: fromResult('organizationId'),
	},
	[AUTH_PATH.ORGANIZATION_REJECT_INVITATION]: {
		action: AuditAction.DELETE,
		targetType: AuditTarget.INVITATION,
		targetId: fromBody('invitationId'),
		organizationId: fromResult('invitation', 'organizationId'),
	},
	[AUTH_PATH.ORGANIZATION_ACCEPT_INVITATION]: {
		action: AuditAction.CREATE,
		targetType: AuditTarget.MEMBER,
		targetId: fromResult('member', 'id'),
		organizationId: fromResult('member', 'organizationId'),
	},
	[AUTH_PATH.ORGANIZATION_CREATE_ROLE]: {
		action: AuditAction.CREATE,
		targetType: AuditTarget.ORGANIZATION_ROLE,
		targetId: fromResult('roleData', 'id'),
		organizationId: requestedOrganization,
		bodyFields: ['role', 'permission'],
	},
	[AUTH_PATH.ORGANIZATION_UPDATE_ROLE]: {
		action: AuditAction.UPDATE,
		targetType: AuditTarget.ORGANIZATION_ROLE,
		targetId: fromResult('roleData', 'id'),
		organizationId: requestedOrganization,
		bodyFields: ['data'],
	},
	[AUTH_PATH.ORGANIZATION_DELETE_ROLE]: {
		action: AuditAction.DELETE,
		targetType: AuditTarget.ORGANIZATION_ROLE,
		targetId: fromBody('roleId'),
		organizationId: requestedOrganization,
		bodyFields: ['roleName'],
	},
	[AUTH_PATH.TWO_FACTOR_VERIFY_TOTP]: {
		...ownTwoFactor,
		action: AuditAction.ACTIVATE,
		applies: ({ session }) =>
			Reflect.get(session.user, 'twoFactorEnabled') !== true,
	},
	[AUTH_PATH.TWO_FACTOR_DISABLE]: {
		...ownTwoFactor,
		action: AuditAction.DEACTIVATE,
	},
	[AUTH_PATH.TWO_FACTOR_GENERATE_BACKUP_CODES]: {
		...ownTwoFactor,
		action: AuditAction.ROTATE_SECRET,
	},
	[AUTH_PATH.PASSKEY_VERIFY_REGISTRATION]: {
		action: AuditAction.CREATE,
		targetType: AuditTarget.PASSKEY,
		targetId: fromResult('id'),
		bodyFields: ['name'],
	},
	[AUTH_PATH.PASSKEY_UPDATE]: {
		action: AuditAction.UPDATE,
		targetType: AuditTarget.PASSKEY,
		targetId: fromBody('id'),
		bodyFields: ['name'],
	},
	[AUTH_PATH.PASSKEY_DELETE]: {
		action: AuditAction.DELETE,
		targetType: AuditTarget.PASSKEY,
		targetId: fromBody('id'),
	},
};
