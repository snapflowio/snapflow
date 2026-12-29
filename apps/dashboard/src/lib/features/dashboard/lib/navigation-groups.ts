/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Path } from '#lib/routing/paths.ts';

export const HOME_ITEM = {
	id: 'home',
	label: 'Home',
	path: Path.HOME,
} as const;

const deploymentPages = [
	{ id: 'deploymentsList', label: 'Deployments', path: Path.DEPLOYMENTS },
	{ id: 'deploymentsQueue', label: 'Queue', path: Path.DEPLOYMENTS_QUEUE },
] as const;

export const mainNavigationGroups = [
	{
		id: 'main',
		label: null,
		items: [
			HOME_ITEM,
			{ id: 'projects', label: 'Projects', path: Path.PROJECTS },
			{
				id: 'deployments',
				label: 'Deployments',
				path: Path.DEPLOYMENTS,
				subs: deploymentPages,
			},
		],
	},
	{
		id: 'run',
		label: 'Run',
		items: [
			{ id: 'sandboxes', label: 'Sandboxes', path: Path.SANDBOXES },
			{ id: 'services', label: 'Services', path: Path.OVERVIEW },
			{ id: 'domains', label: 'Domains', path: Path.OVERVIEW_DOMAINS },
		],
	},
	{
		id: 'storage',
		label: 'Storage',
		items: [
			{ id: 'volumes', label: 'Volumes', path: Path.VOLUMES },
			{ id: 'snapshots', label: 'Snapshots', path: Path.SNAPSHOTS },
			{ id: 'backups', label: 'Backups', path: Path.OVERVIEW_BACKUPS },
		],
	},
	{
		id: 'host',
		label: 'Host',
		items: [
			{ id: 'machines', label: 'Machines', path: Path.MACHINES },
			{ id: 'earnings', label: 'Earnings', path: Path.EARNINGS },
			{ id: 'hostPricing', label: 'Pricing', path: Path.HOST_PRICING },
		],
	},
	{
		id: 'explore',
		label: 'Explore',
		items: [{ id: 'listings', label: 'Marketplace', path: Path.LISTINGS }],
	},
] as const;

export const billingNavigationGroups = [
	{
		id: 'billingSummary',
		label: null,
		items: [{ id: 'billingOverview', label: 'Overview', path: Path.BILLING }],
	},
	{
		id: 'billingUsage',
		label: 'Usage',
		items: [
			{
				id: 'billingProjectUsage',
				label: 'Project usage',
				path: Path.BILLING_USAGE,
			},
			{
				id: 'billingSandboxUsage',
				label: 'Sandbox usage',
				path: Path.BILLING_USAGE_SANDBOXES,
			},
		],
	},
	{
		id: 'billingHistory',
		label: 'History',
		items: [
			{
				id: 'billingTransactions',
				label: 'Transactions',
				path: Path.BILLING_TRANSACTIONS,
			},
			{
				id: 'billingStatements',
				label: 'Statements',
				path: Path.BILLING_STATEMENTS,
			},
		],
	},
	{
		id: 'billingWallet',
		label: 'Wallet',
		items: [
			{ id: 'wallet', label: 'Team wallet', path: Path.BILLING_WALLET },
			{
				id: 'walletKeys',
				label: 'Member keys',
				path: Path.BILLING_WALLET_KEYS,
			},
			{
				id: 'walletRecovery',
				label: 'Recovery',
				path: Path.BILLING_WALLET_RECOVERY,
			},
			{
				id: 'walletActivity',
				label: 'Wallet activity',
				path: Path.BILLING_WALLET_ACTIVITY,
			},
		],
	},
] as const;

export const settingsNavigationGroups = [
	{
		id: 'settingsAccount',
		label: 'Account',
		items: [
			{ id: 'account', label: 'Profile', path: Path.ACCOUNT },
			{ id: 'accountSecurity', label: 'Security', path: Path.ACCOUNT_SECURITY },
			{ id: 'invitations', label: 'Invitations', path: Path.INVITATIONS },
			{ id: 'accountCheck', label: 'Account check', path: Path.ACCOUNT_CHECK },
		],
	},
	{
		id: 'settingsOrganization',
		label: 'Organization',
		items: [
			{ id: 'settings', label: 'General', path: Path.SETTINGS },
			{ id: 'members', label: 'Members', path: Path.MEMBERS },
			{
				id: 'settingsApiKeys',
				label: 'API keys',
				path: Path.SETTINGS_API_KEYS,
			},
			{
				id: 'settingsWebhooks',
				label: 'Webhooks',
				path: Path.SETTINGS_WEBHOOKS,
			},
			{ id: 'settingsTags', label: 'Tags', path: Path.SETTINGS_TAGS },
			{
				id: 'settingsDefaults',
				label: 'Defaults',
				path: Path.SETTINGS_DEFAULTS,
			},
			{ id: 'settingsLimits', label: 'Limits', path: Path.SETTINGS_LIMITS },
			{
				id: 'settingsBilling',
				label: 'Billing details',
				path: Path.SETTINGS_BILLING,
			},
			{ id: 'audit', label: 'Audit log', path: Path.AUDIT },
			{ id: 'hostProfile', label: 'Host profile', path: Path.HOST_PROFILE },
		],
	},
	{
		id: 'settingsIntegrations',
		label: 'Integrations',
		items: [
			{
				id: 'settingsGitProviders',
				label: 'Git providers',
				path: Path.SETTINGS_GIT_PROVIDERS,
			},
			{
				id: 'settingsSshKeys',
				label: 'SSH keys',
				path: Path.SETTINGS_SSH_KEYS,
			},
			{
				id: 'settingsNotifications',
				label: 'Notifications',
				path: Path.SETTINGS_NOTIFICATIONS,
			},
			{
				id: 'settingsDestinations',
				label: 'Destinations',
				path: Path.SETTINGS_DESTINATIONS,
			},
			{ id: 'registries', label: 'Registries', path: Path.REGISTRIES },
			{ id: 'secrets', label: 'Secrets', path: Path.SECRETS },
		],
	},
] as const;

export const adminNavigationGroups = [
	{
		id: 'adminCustomers',
		label: 'Customers',
		items: [
			{
				id: 'adminOrganizationsArea',
				label: 'Organizations',
				path: Path.ADMIN_ORGANIZATIONS,
				subs: [
					{
						id: 'adminOrganizations',
						label: 'All organizations',
						path: Path.ADMIN_ORGANIZATIONS,
					},
					{
						id: 'adminQuotaRequests',
						label: 'Quota requests',
						path: Path.ADMIN_QUOTA_REQUESTS,
					},
				],
			},
			{ id: 'adminUsers', label: 'Users', path: Path.ADMIN_USERS },
		],
	},
	{
		id: 'adminTrust',
		label: 'Trust and safety',
		items: [
			{
				id: 'adminAbuseArea',
				label: 'Abuse',
				path: Path.ADMIN_ABUSE,
				subs: [
					{ id: 'adminAbuse', label: 'Abuse reports', path: Path.ADMIN_ABUSE },
					{
						id: 'adminAbuseCases',
						label: 'Abuse cases',
						path: Path.ADMIN_ABUSE_CASES,
					},
				],
			},
			{
				id: 'adminSanctionsArea',
				label: 'Sanctions',
				path: Path.ADMIN_SANCTIONS_CASES,
				subs: [
					{
						id: 'adminSanctionsCases',
						label: 'Sanctions cases',
						path: Path.ADMIN_SANCTIONS_CASES,
					},
					{
						id: 'adminSanctionsLists',
						label: 'Sanctions lists',
						path: Path.ADMIN_SANCTIONS_LISTS,
					},
					{
						id: 'adminOfacReports',
						label: 'OFAC reports',
						path: Path.ADMIN_OFAC_REPORTS,
					},
				],
			},
		],
	},
	{
		id: 'adminMoney',
		label: 'Money',
		items: [
			{
				id: 'adminPaymentsArea',
				label: 'Payments',
				path: Path.ADMIN_SETTLEMENT,
				subs: [
					{
						id: 'adminSettlement',
						label: 'Collections',
						path: Path.ADMIN_SETTLEMENT,
					},
					{ id: 'adminRefunds', label: 'Refunds', path: Path.ADMIN_REFUNDS },
					{
						id: 'adminEarningsPostings',
						label: 'Earnings postings',
						path: Path.ADMIN_SETTLEMENT_POSTINGS,
					},
					{
						id: 'adminEarningsReductions',
						label: 'Earnings reductions',
						path: Path.ADMIN_EARNINGS_REDUCTIONS,
					},
				],
			},
			{
				id: 'adminTaxArea',
				label: 'Tax',
				path: Path.ADMIN_TAX,
				subs: [
					{ id: 'adminTaxYears', label: 'Tax years', path: Path.ADMIN_TAX },
					{
						id: 'adminVatPayments',
						label: 'VAT payments',
						path: Path.ADMIN_VAT,
					},
				],
			},
		],
	},
	{
		id: 'adminInfrastructure',
		label: 'Infrastructure',
		items: [
			{
				id: 'adminMachinesArea',
				label: 'Machines',
				path: Path.ADMIN_MACHINES,
				subs: [
					{
						id: 'adminMachines',
						label: 'All machines',
						path: Path.ADMIN_MACHINES,
					},
					{
						id: 'adminHostVerifications',
						label: 'Host verification',
						path: Path.ADMIN_HOST_VERIFICATIONS,
					},
					{
						id: 'adminBannedHardware',
						label: 'Banned hardware',
						path: Path.ADMIN_BANNED_HARDWARE,
					},
				],
			},
			{
				id: 'adminListingsArea',
				label: 'Listings',
				path: Path.ADMIN_LISTINGS,
				subs: [
					{
						id: 'adminListings',
						label: 'All listings',
						path: Path.ADMIN_LISTINGS,
					},
					{
						id: 'adminListingReviews',
						label: 'Listing reviews',
						path: Path.ADMIN_LISTING_REVIEWS,
					},
				],
			},
			{
				id: 'adminEdgesArea',
				label: 'Edges',
				path: Path.ADMIN_EDGES,
				subs: [
					{ id: 'adminEdges', label: 'All edges', path: Path.ADMIN_EDGES },
					{
						id: 'adminCutovers',
						label: 'Edge cutovers',
						path: Path.ADMIN_CUTOVERS,
					},
				],
			},
		],
	},
	{
		id: 'adminPlatform',
		label: 'Platform',
		items: [
			{ id: 'adminAlerts', label: 'Alerts', path: Path.ADMIN_ALERTS },
			{
				id: 'adminSettingsArea',
				label: 'Settings',
				path: Path.ADMIN_SETTINGS,
				subs: [
					{ id: 'adminSettings', label: 'General', path: Path.ADMIN_SETTINGS },
					{
						id: 'adminSettingsMarketplace',
						label: 'Marketplace',
						path: Path.ADMIN_SETTINGS_MARKETPLACE,
					},
					{
						id: 'adminSettingsNetwork',
						label: 'Network',
						path: Path.ADMIN_SETTINGS_NETWORK,
					},
					{
						id: 'adminSettingsMachines',
						label: 'Machine policy',
						path: Path.ADMIN_SETTINGS_MACHINES,
					},
					{
						id: 'adminSettingsOperations',
						label: 'Operations',
						path: Path.ADMIN_SETTINGS_OPERATIONS,
					},
				],
			},
		],
	},
] as const;

export const AREA_GROUP_LABEL = 'Manage';

export const AREA_PARENTS = {
	billing: { id: 'billing', label: 'Billing' },
	settings: { id: 'settingsArea', label: 'Settings' },
	admin: { id: 'adminArea', label: 'Admin' },
} as const;

type NavigationGroup =
	| (typeof mainNavigationGroups)[number]
	| (typeof billingNavigationGroups)[number]
	| (typeof settingsNavigationGroups)[number]
	| (typeof adminNavigationGroups)[number];
type NavigationItem = NavigationGroup['items'][number];
type NavigationSubItem = Extract<
	NavigationItem,
	{ subs: unknown }
>['subs'][number];

export type DashboardNavigationItemId =
	| NavigationItem['id']
	| NavigationSubItem['id']
	| (typeof AREA_PARENTS)[keyof typeof AREA_PARENTS]['id'];

export interface DashboardNavigationItemView {
	id: DashboardNavigationItemId;
	label: string;
	path: Path;
	subs?: readonly DashboardNavigationItemView[];
}

export interface DashboardNavigationGroupView {
	id: NavigationGroup['id'];
	items: readonly DashboardNavigationItemView[];
	label: string | null;
}

export function navigationPages(
	groups: readonly DashboardNavigationGroupView[]
): readonly DashboardNavigationItemView[] {
	return groups.flatMap(({ items }) =>
		items.flatMap((item) => item.subs ?? [item])
	);
}
