/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */
import type { OrganizationPermissions } from '@snapflow/organization-access';
import {
	MILLISECONDS_PER_MINUTE,
	SECONDS_PER_DAY,
	SECONDS_PER_HOUR,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';

export const AUTH_RATE_LIMIT_RULES = {
	'/email-otp/send-verification-otp': {
		window: 5 * SECONDS_PER_MINUTE,
		max: 3,
	},
	'/email-otp/request-email-change': {
		window: 5 * SECONDS_PER_MINUTE,
		max: 5,
	},
	'/email-otp/*': { window: SECONDS_PER_MINUTE, max: 5 },
	'/sign-in/email-otp': { window: 5 * SECONDS_PER_MINUTE, max: 5 },
	'/sign-in/*': { window: SECONDS_PER_MINUTE, max: 5 },
	'/passkey/generate-authenticate-options': {
		window: SECONDS_PER_MINUTE,
		max: 10,
	},
	'/passkey/verify-authentication': { window: SECONDS_PER_MINUTE, max: 10 },
	'/two-factor/verify-totp': { window: 5 * SECONDS_PER_MINUTE, max: 5 },
	'/two-factor/verify-backup-code': {
		window: 5 * SECONDS_PER_MINUTE,
		max: 5,
	},
	'/organization/invite-member': { window: SECONDS_PER_HOUR, max: 30 },
	'/admin/impersonate-user': { window: SECONDS_PER_MINUTE, max: 5 },
	'/delete-user': { window: SECONDS_PER_MINUTE, max: 3 },
} as const satisfies Record<string, { max: number; window: number }>;

export const SESSION_FRESH_AGE_SECONDS = SECONDS_PER_DAY;

export const AUTH_FIND_MANY_LIMIT = 1000;

export const SECOND_FACTOR_LOCKOUT = {
	maximumFailures: 10,
	durationMilliseconds: 15 * MILLISECONDS_PER_MINUTE,
} as const;

export const EMAIL_OTP_LENGTH = 6;
export const EMAIL_OTP_EXPIRES_IN_SECONDS = 10 * SECONDS_PER_MINUTE;
export const EMAIL_OTP_ALLOWED_ATTEMPTS = 3;

export const IMPERSONATION_SESSION_DURATION_SECONDS = 30 * SECONDS_PER_MINUTE;

export const IMPERSONATION_ALLOWED_PERMISSIONS: OrganizationPermissions = {
	member: ['read'],
	invitation: ['read'],
	ac: ['read'],
	apiKey: ['read'],
	sandboxes: ['read', 'write', 'delete'],
	snapshots: ['read', 'write', 'delete'],
	registries: ['read'],
	volumes: ['read', 'write', 'delete'],
	machines: ['read', 'write', 'delete'],
	audit_logs: ['read'],
	billing: ['read'],
	payouts: ['read'],
	secrets: ['read', 'use'],
	listings: ['read'],
	webhooks: ['read'],
	projects: ['read', 'write', 'delete'],
	environments: ['read', 'write', 'delete'],
	services: ['read', 'write', 'delete', 'deploy'],
	env_vars: ['read'],
	deployments: ['read', 'cancel', 'rollback'],
	domains: ['read', 'write', 'delete'],
	backups: ['read', 'write', 'delete'],
	schedules: ['read', 'write', 'delete', 'run'],
	destinations: ['read'],
	git_providers: ['read'],
	ssh_keys: ['read'],
	notifications: ['read'],
	terminal: ['use'],
	templates: ['read'],
};

export const AUTH_COOKIE_PREFIX = {
	SECURE: '__Host-snapflow',
	PLAIN: 'snapflow',
} as const;

const AUTH_SESSION_COOKIE_NAME = 'session_token';

export const AUTH_SESSION_COOKIE = {
	SECURE: `${AUTH_COOKIE_PREFIX.SECURE}.${AUTH_SESSION_COOKIE_NAME}`,
	PLAIN: `${AUTH_COOKIE_PREFIX.PLAIN}.${AUTH_SESSION_COOKIE_NAME}`,
} as const;
