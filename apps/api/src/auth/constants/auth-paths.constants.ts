/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const AUTH_BASE_PATH = '/api/auth';

export const AUTH_PATH = {
	GET_SESSION: '/get-session',
	SIGN_OUT: '/sign-out',
	LIST_SESSIONS: '/list-sessions',
	REVOKE_SESSION: '/revoke-session',
	ADMIN_PREFIX: '/admin/',
	ADMIN_REMOVE_USER: '/admin/remove-user',
	ADMIN_IMPERSONATE_USER: '/admin/impersonate-user',
	ADMIN_STOP_IMPERSONATING: '/admin/stop-impersonating',
	ADMIN_SET_ROLE: '/admin/set-role',
	ADMIN_UPDATE_USER: '/admin/update-user',
	ADMIN_BAN_USER: '/admin/ban-user',
	ADMIN_UNBAN_USER: '/admin/unban-user',
	ADMIN_REVOKE_USER_SESSION: '/admin/revoke-user-session',
	ADMIN_REVOKE_USER_SESSIONS: '/admin/revoke-user-sessions',
	DELETE_USER: '/delete-user',
	EMAIL_OTP_SEND: '/email-otp/send-verification-otp',
	EMAIL_OTP_REQUEST_EMAIL_CHANGE: '/email-otp/request-email-change',
	EMAIL_OTP_CHANGE_EMAIL: '/email-otp/change-email',
	ORGANIZATION_PREFIX: '/organization/',
	ORGANIZATION_CREATE: '/organization/create',
	ORGANIZATION_UPDATE: '/organization/update',
	ORGANIZATION_LEAVE: '/organization/leave',
	ORGANIZATION_SET_ACTIVE: '/organization/set-active',
	ORGANIZATION_INVITE_MEMBER: '/organization/invite-member',
	ORGANIZATION_CANCEL_INVITATION: '/organization/cancel-invitation',
	ORGANIZATION_ACCEPT_INVITATION: '/organization/accept-invitation',
	ORGANIZATION_REJECT_INVITATION: '/organization/reject-invitation',
	ORGANIZATION_REMOVE_MEMBER: '/organization/remove-member',
	ORGANIZATION_UPDATE_MEMBER_ROLE: '/organization/update-member-role',
	ORGANIZATION_CREATE_ROLE: '/organization/create-role',
	ORGANIZATION_UPDATE_ROLE: '/organization/update-role',
	ORGANIZATION_DELETE_ROLE: '/organization/delete-role',
	API_KEY_PREFIX: '/api-key/',
	API_KEY_UPDATE: '/api-key/update',
	PASSKEY_REGISTRATION_OPTIONS: '/passkey/generate-register-options',
	PASSKEY_AUTHENTICATION_OPTIONS: '/passkey/generate-authenticate-options',
	PASSKEY_VERIFY_AUTHENTICATION: '/passkey/verify-authentication',
	PASSKEY_DELETE: '/passkey/delete-passkey',
	PASSKEY_UPDATE: '/passkey/update-passkey',
	PASSKEY_VERIFY_REGISTRATION: '/passkey/verify-registration',
	TWO_FACTOR_DISABLE: '/two-factor/disable',
	TWO_FACTOR_GENERATE_BACKUP_CODES: '/two-factor/generate-backup-codes',
	TWO_FACTOR_VERIFY_TOTP: '/two-factor/verify-totp',
	TWO_FACTOR_VERIFY_BACKUP_CODE: '/two-factor/verify-backup-code',
} as const;

export const SECOND_FACTOR_STEP_UP_PATHS: ReadonlySet<string> = new Set([
	AUTH_PATH.TWO_FACTOR_VERIFY_TOTP,
	AUTH_PATH.TWO_FACTOR_VERIFY_BACKUP_CODE,
]);

export const PENDING_SECOND_FACTOR_AUTH_PATHS: ReadonlySet<string> = new Set([
	...SECOND_FACTOR_STEP_UP_PATHS,
	AUTH_PATH.GET_SESSION,
	AUTH_PATH.SIGN_OUT,
	AUTH_PATH.EMAIL_OTP_SEND,
	AUTH_PATH.PASSKEY_AUTHENTICATION_OPTIONS,
	AUTH_PATH.PASSKEY_VERIFY_AUTHENTICATION,
	'/sign-in/email-otp',
	'/sign-in/social',
	'/callback/:id',
	'/error',
]);

export const HUMAN_VERIFIED_AUTH_PATHS = [AUTH_PATH.EMAIL_OTP_SEND];

export const HUMAN_VERIFICATION_ACTION = 'sign-in';

export const FRESH_SESSION_AUTH_PATHS: ReadonlySet<string> = new Set([
	AUTH_PATH.ADMIN_BAN_USER,
	AUTH_PATH.ADMIN_IMPERSONATE_USER,
	AUTH_PATH.ADMIN_REMOVE_USER,
	AUTH_PATH.ADMIN_REVOKE_USER_SESSION,
	AUTH_PATH.ADMIN_REVOKE_USER_SESSIONS,
	AUTH_PATH.ADMIN_SET_ROLE,
	AUTH_PATH.ADMIN_UNBAN_USER,
	AUTH_PATH.ADMIN_UPDATE_USER,
	AUTH_PATH.API_KEY_UPDATE,
	AUTH_PATH.EMAIL_OTP_CHANGE_EMAIL,
	AUTH_PATH.EMAIL_OTP_REQUEST_EMAIL_CHANGE,
	'/get-access-token',
	AUTH_PATH.ORGANIZATION_INVITE_MEMBER,
	AUTH_PATH.ORGANIZATION_REMOVE_MEMBER,
	AUTH_PATH.ORGANIZATION_UPDATE_MEMBER_ROLE,
	AUTH_PATH.ORGANIZATION_UPDATE_ROLE,
	AUTH_PATH.PASSKEY_DELETE,
	'/refresh-token',
	AUTH_PATH.TWO_FACTOR_DISABLE,
	'/two-factor/enable',
	AUTH_PATH.TWO_FACTOR_GENERATE_BACKUP_CODES,
	'/two-factor/get-totp-uri',
	'/unlink-account',
]);

export const IMPERSONATION_ALLOWED_AUTH_PATHS: ReadonlySet<string> = new Set([
	AUTH_PATH.GET_SESSION,
	AUTH_PATH.SIGN_OUT,
	AUTH_PATH.ADMIN_STOP_IMPERSONATING,
	'/organization/list',
	'/organization/get-full-organization',
	'/organization/get-organization',
	'/organization/get-active-member',
	'/organization/get-active-member-role',
	AUTH_PATH.ORGANIZATION_SET_ACTIVE,
	'/organization/list-members',
	'/organization/list-roles',
	'/organization/get-role',
	'/organization/list-invitations',
	'/organization/list-user-invitations',
	'/organization/get-invitation',
	'/organization/has-permission',
	'/api-key/list',
	'/api-key/get',
	'/passkey/list-user-passkeys',
]);

export const ORGANIZATION_SCOPED_AUTH_PREFIXES = [
	AUTH_PATH.ORGANIZATION_PREFIX,
	AUTH_PATH.API_KEY_PREFIX,
];

export const ORGANIZATION_KEYED_AUTH_PATHS: ReadonlySet<string> = new Set([
	AUTH_PATH.ORGANIZATION_CREATE,
	AUTH_PATH.ORGANIZATION_UPDATE,
	'/organization/delete',
	'/organization/check-slug',
	'/organization/get-full-organization',
	'/organization/get-organization',
	'/organization/has-permission',
	'/organization/list-members',
	'/organization/list-invitations',
	'/organization/list-roles',
	'/organization/get-role',
	AUTH_PATH.ORGANIZATION_INVITE_MEMBER,
	AUTH_PATH.ORGANIZATION_REMOVE_MEMBER,
	AUTH_PATH.ORGANIZATION_UPDATE_MEMBER_ROLE,
	AUTH_PATH.ORGANIZATION_CREATE_ROLE,
	AUTH_PATH.ORGANIZATION_UPDATE_ROLE,
	AUTH_PATH.ORGANIZATION_DELETE_ROLE,
	'/api-key/create',
	'/api-key/list',
]);

export const ORGANIZATION_SLUG_FIELD = 'organizationSlug';

export const SANCTIONS_SUSPENDED_AUTH_PATHS: ReadonlySet<string> = new Set([
	...PENDING_SECOND_FACTOR_AUTH_PATHS,
	AUTH_PATH.LIST_SESSIONS,
	AUTH_PATH.REVOKE_SESSION,
	'/revoke-sessions',
	'/revoke-other-sessions',
	AUTH_PATH.DELETE_USER,
	'/delete-user/callback',
	'/organization/list',
	AUTH_PATH.ORGANIZATION_SET_ACTIVE,
	'/organization/get-active-member',
	'/organization/get-active-member-role',
	'/organization/list-user-invitations',
	AUTH_PATH.ORGANIZATION_REJECT_INVITATION,
	AUTH_PATH.ORGANIZATION_LEAVE,
]);

export const DISABLED_AUTH_PATHS = [
	'/sign-in/email',
	'/sign-up/email',
	'/request-password-reset',
	'/reset-password',
	'/change-password',
	'/verify-password',
	'/send-verification-email',
	'/verify-email',
	'/admin/create-user',
	'/admin/set-user-password',
	'/email-otp/request-password-reset',
	'/email-otp/reset-password',
	'/forget-password/email-otp',
	'/two-factor/send-otp',
	'/two-factor/verify-otp',
	'/api-key/create',
	'/api-key/delete',
];
