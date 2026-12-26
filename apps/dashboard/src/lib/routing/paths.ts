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
	SETUP: 'setup',
	PROJECTS: 'projects',
	OVERVIEW: 'overview',
	OVERVIEW_DOMAINS: 'overview/domains',
	OVERVIEW_BACKUPS: 'overview/backups',
	DEPLOYMENTS: 'deployments',
	DEPLOYMENTS_QUEUE: 'deployments/queue',
	SANDBOXES: 'sandboxes',
	LISTINGS: 'listings',
	SNAPSHOTS: 'snapshots',
	MACHINES: 'machines',
	MACHINES_ADD: 'machines/add',
	SECRETS: 'secrets',
	REGISTRIES: 'registries',
	VOLUMES: 'volumes',
	AUDIT: 'audit',
	MEMBERS: 'members',
	MEMBER_ROLES: 'members/roles',
	BILLING: 'billing',
	BILLING_USAGE: 'billing/usage',
	BILLING_USAGE_SANDBOXES: 'billing/usage/sandboxes',
	BILLING_TRANSACTIONS: 'billing/transactions',
	BILLING_STATEMENTS: 'billing/statements',
	BILLING_WALLET: 'billing/wallet',
	BILLING_WALLET_KEYS: 'billing/wallet/keys',
	BILLING_WALLET_RECOVERY: 'billing/wallet/recovery',
	BILLING_WALLET_ACTIVITY: 'billing/wallet/activity',
	EARNINGS: 'earnings',
	HOST_PRICING: 'pricing',
	HOST_PROFILE: 'host-profile',
	HOST_TAX: 'host-profile/tax',
	SETTINGS: 'settings',
	SETTINGS_DEFAULTS: 'settings/defaults',
	SETTINGS_LIMITS: 'settings/limits',
	SETTINGS_API_KEYS: 'settings/api-keys',
	SETTINGS_WEBHOOKS: 'settings/webhooks',
	SETTINGS_BILLING: 'settings/billing',
	SETTINGS_TAGS: 'settings/tags',
	SETTINGS_DESTINATIONS: 'settings/destinations',
	SETTINGS_GIT_PROVIDERS: 'settings/git-providers',
	SETTINGS_SSH_KEYS: 'settings/ssh-keys',
	SETTINGS_NOTIFICATIONS: 'settings/notifications',
	INVITATIONS: 'invitations',
	AUTO_TOP_UP_TURN_OFF: 'auto-top-up/turn-off',
	ACCOUNT: 'account',
	ACCOUNT_SECURITY: 'account/security',
	ACCOUNT_CHECK: 'account-check',
	ADMIN: 'admin',
	ADMIN_SETTINGS: 'admin/settings',
	ADMIN_SETTINGS_MARKETPLACE: 'admin/settings/marketplace',
	ADMIN_SETTINGS_NETWORK: 'admin/settings/network',
	ADMIN_SETTINGS_MACHINES: 'admin/settings/machines',
	ADMIN_SETTINGS_OPERATIONS: 'admin/settings/operations',
	ADMIN_ALERTS: 'admin/alerts',
	ADMIN_ORGANIZATIONS: 'admin/organizations',
	ADMIN_QUOTA_REQUESTS: 'admin/quota-requests',
	ADMIN_USERS: 'admin/users',
	ADMIN_MACHINES: 'admin/machines',
	ADMIN_LISTINGS: 'admin/listings',
	ADMIN_LISTING_REVIEWS: 'admin/listings/reviews',
	ADMIN_HOST_VERIFICATIONS: 'admin/listings/hosts',
	ADMIN_BANNED_HARDWARE: 'admin/listings/banned-hardware',
	ADMIN_EDGES: 'admin/edges',
	ADMIN_CUTOVERS: 'admin/cutovers',
	ADMIN_ABUSE: 'admin/abuse',
	ADMIN_ABUSE_CASES: 'admin/abuse/cases',
	ADMIN_REFUNDS: 'admin/refunds',
	ADMIN_SETTLEMENT: 'admin/settlement',
	ADMIN_SETTLEMENT_POSTINGS: 'admin/settlement/postings',
	ADMIN_EARNINGS_REDUCTIONS: 'admin/settlement/reductions',
	ADMIN_SANCTIONS_CASES: 'admin/sanctions-cases',
	ADMIN_SANCTIONS_LISTS: 'admin/sanctions-lists',
	ADMIN_OFAC_REPORTS: 'admin/ofac-reports',
	ADMIN_TAX: 'admin/tax',
	ADMIN_VAT: 'admin/vat',
} as const satisfies Record<string, Pathname>;

export type Path = (typeof Path)[keyof typeof Path];

export function resolvePath(path: Path): ResolvedPathname {
	return resolve(path as typeof Path.HOME);
}
