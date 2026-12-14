/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { resolve } from '$app/paths';
import type { Path as Pathname, ResolvedPathname } from '$app/types';

export const Path = {
	LOGIN: 'login',
	SIGNUP: 'signup',
	SIGNUP_PASSKEY: 'signup/passkey',
	HOME: '',
	SANDBOXES: 'sandboxes',
	TEMPLATES: 'templates',
	DEPLOYMENTS: 'deployments',
	LISTINGS: 'listings',
	SNAPSHOTS: 'snapshots',
	MACHINES: 'machines',
	MACHINES_ADD: 'machines/add',
	SECRETS: 'secrets',
	REGISTRIES: 'registries',
	VOLUMES: 'volumes',
	AUDIT: 'audit',
	MEMBERS: 'members',
	MEMBER_INVITATIONS: 'members/invitations',
	MEMBER_ROLES: 'members/roles',
	BILLING: 'billing',
	BILLING_USAGE: 'billing/usage',
	BILLING_HISTORY: 'billing/history',
	BILLING_WALLET: 'billing/wallet',
	EARNINGS: 'earnings',
	HOST_PRICING: 'pricing',
	HOST_PROFILE: 'host-profile',
	SETTINGS: 'settings',
	SETTINGS_DEFAULTS: 'settings/defaults',
	SETTINGS_LIMITS: 'settings/limits',
	SETTINGS_API_KEYS: 'settings/api-keys',
	SETTINGS_WEBHOOKS: 'settings/webhooks',
	SETTINGS_BILLING: 'settings/billing',
	INVITATIONS: 'invitations',
	ACCOUNT: 'account',
	ACCOUNT_SECURITY: 'account/security',
	ADMIN: 'admin',
	ADMIN_SETTINGS: 'admin/settings',
	ADMIN_ORGANIZATIONS: 'admin/organizations',
	ADMIN_USERS: 'admin/users',
	ADMIN_MACHINES: 'admin/machines',
	ADMIN_LISTINGS: 'admin/listings',
	ADMIN_EDGES: 'admin/edges',
	ADMIN_CUTOVERS: 'admin/cutovers',
	ADMIN_ABUSE: 'admin/abuse',
	ADMIN_REFUNDS: 'admin/refunds',
	ADMIN_SANCTIONS_HOLDS: 'admin/sanctions-holds',
} as const satisfies Record<string, Pathname>;

export type Path = (typeof Path)[keyof typeof Path];

export function resolvePath(path: Path): ResolvedPathname {
	return resolve(path as typeof Path.HOME);
}
