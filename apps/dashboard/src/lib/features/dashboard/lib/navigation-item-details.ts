/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import Activity from '@lucide/svelte/icons/activity';
import ArchiveRestore from '@lucide/svelte/icons/archive-restore';
import ArrowLeftRight from '@lucide/svelte/icons/arrow-left-right';
import BadgeCheck from '@lucide/svelte/icons/badge-check';
import Bell from '@lucide/svelte/icons/bell';
import BellRing from '@lucide/svelte/icons/bell-ring';
import Boxes from '@lucide/svelte/icons/boxes';
import Calculator from '@lucide/svelte/icons/calculator';
import CircleMinus from '@lucide/svelte/icons/circle-minus';
import Cpu from '@lucide/svelte/icons/cpu';
import CreditCard from '@lucide/svelte/icons/credit-card';
import Database from '@lucide/svelte/icons/database';
import FileKey from '@lucide/svelte/icons/file-key';
import FileSpreadsheet from '@lucide/svelte/icons/file-spreadsheet';
import FileText from '@lucide/svelte/icons/file-text';
import Flag from '@lucide/svelte/icons/flag';
import Gauge from '@lucide/svelte/icons/gauge';
import GitBranch from '@lucide/svelte/icons/git-branch';
import Globe from '@lucide/svelte/icons/globe';
import HandCoins from '@lucide/svelte/icons/hand-coins';
import HardDriveUpload from '@lucide/svelte/icons/hard-drive-upload';
import History from '@lucide/svelte/icons/history';
import IdCard from '@lucide/svelte/icons/id-card';
import ImageUp from '@lucide/svelte/icons/image';
import Key from '@lucide/svelte/icons/key';
import KeyRound from '@lucide/svelte/icons/key-round';
import Landmark from '@lucide/svelte/icons/landmark';
import Layers from '@lucide/svelte/icons/layers';
import LayoutDashboard from '@lucide/svelte/icons/layout-dashboard';
import LifeBuoy from '@lucide/svelte/icons/life-buoy';
import ListChecks from '@lucide/svelte/icons/list-checks';
import ListFilter from '@lucide/svelte/icons/list-filter';
import ListOrdered from '@lucide/svelte/icons/list-ordered';
import LockKeyhole from '@lucide/svelte/icons/lock-keyhole';
import Mail from '@lucide/svelte/icons/mail';
import Percent from '@lucide/svelte/icons/percent';
import ReceiptText from '@lucide/svelte/icons/receipt-text';
import RefreshCw from '@lucide/svelte/icons/refresh-cw';
import Scale from '@lucide/svelte/icons/scale';
import ServerIcon from '@lucide/svelte/icons/server';
import Settings from '@lucide/svelte/icons/settings';
import ShieldAlert from '@lucide/svelte/icons/shield-alert';
import ShieldBan from '@lucide/svelte/icons/shield-ban';
import ShieldCheck from '@lucide/svelte/icons/shield-check';
import ShieldQuestion from '@lucide/svelte/icons/shield-question';
import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal';
import Store from '@lucide/svelte/icons/store';
import Tags from '@lucide/svelte/icons/tags';
import User from '@lucide/svelte/icons/user';
import Users from '@lucide/svelte/icons/users';
import WalletIcon from '@lucide/svelte/icons/wallet';
import Webhook from '@lucide/svelte/icons/webhook';
import Connections from '#lib/components/icons/connections.svelte';
import Folder from '#lib/components/icons/folder.svelte';
import HexSimple from '#lib/components/icons/hex-simple.svelte';
import Home from '#lib/components/icons/home.svelte';
import type { IconComponent } from '#lib/components/icons/icon-component.ts';
import TerminalWindow from '#lib/components/icons/terminal-window.svelte';
import {
	type OrganizationAccess,
	type OrganizationPermission,
	SANDBOX_ACCESS,
	SNAPSHOT_ACCESS,
} from '#lib/features/organizations/lib/organization-permission.ts';
import type { DashboardNavigationItemId } from './navigation-groups.ts';

const BILLING_READ: OrganizationPermission = { billing: ['read'] };
const DEPLOYMENTS_READ: OrganizationPermission = {
	deployments: ['read'],
};

export const NAVIGATION_READ_PERMISSIONS: Partial<
	Record<DashboardNavigationItemId, OrganizationAccess>
> = {
	projects: { projects: ['read'] },
	services: { services: ['read'] },
	domains: { domains: ['read'] },
	backups: { backups: ['read'] },
	deployments: DEPLOYMENTS_READ,
	deploymentsList: DEPLOYMENTS_READ,
	deploymentsQueue: DEPLOYMENTS_READ,
	sandboxes: SANDBOX_ACCESS,
	snapshots: SNAPSHOT_ACCESS,
	volumes: { volumes: ['read'] },
	secrets: { secrets: ['read'] },
	machines: { machines: ['read'] },
	hostPricing: { listings: ['read'] },
	audit: { audit_logs: ['read'] },
	accountCheck: BILLING_READ,
	billingOverview: BILLING_READ,
	billingProjectUsage: BILLING_READ,
	billingSandboxUsage: BILLING_READ,
	billingTransactions: BILLING_READ,
	billingStatements: BILLING_READ,
	wallet: BILLING_READ,
	walletKeys: BILLING_READ,
	walletRecovery: BILLING_READ,
	walletActivity: BILLING_READ,
	settingsBilling: BILLING_READ,
	earnings: { payouts: ['read'] },
	hostProfile: { listings: ['read'] },
	settingsWebhooks: { webhooks: ['read'] },
	settingsTags: { projects: ['read'] },
	settingsNotifications: { notifications: ['read'] },
	settingsDestinations: { destinations: ['read'] },
	settingsGitProviders: { git_providers: ['read'] },
	settingsSshKeys: { ssh_keys: ['read'] },
	registries: { registries: ['read'] },
};

export const DASHBOARD_ITEM_ICONS = {
	home: Home,
	projects: Folder,
	services: Layers,
	domains: Globe,
	backups: ArchiveRestore,
	deployments: Boxes,
	deploymentsList: Boxes,
	deploymentsQueue: ListOrdered,
	sandboxes: TerminalWindow,
	listings: Cpu,
	snapshots: ImageUp,
	volumes: Database,
	registries: HexSimple,
	secrets: Key,
	machines: ServerIcon,
	hostPricing: Calculator,
	wallet: WalletIcon,
	walletKeys: KeyRound,
	walletRecovery: LifeBuoy,
	walletActivity: History,
	audit: ShieldCheck,
	members: Users,
	billing: CreditCard,
	billingOverview: LayoutDashboard,
	billingProjectUsage: Folder,
	billingSandboxUsage: TerminalWindow,
	billingTransactions: ArrowLeftRight,
	billingStatements: ReceiptText,
	earnings: HandCoins,
	hostProfile: IdCard,
	settings: Settings,
	settingsArea: Settings,
	account: User,
	accountSecurity: LockKeyhole,
	accountCheck: ShieldQuestion,
	invitations: Mail,
	settingsDefaults: SlidersHorizontal,
	settingsLimits: Gauge,
	settingsBilling: ReceiptText,
	settingsApiKeys: KeyRound,
	settingsWebhooks: Webhook,
	settingsTags: Tags,
	settingsNotifications: Bell,
	settingsDestinations: HardDriveUpload,
	settingsGitProviders: GitBranch,
	settingsSshKeys: FileKey,
	adminArea: ShieldCheck,
	adminOrganizationsArea: Users,
	adminAbuseArea: Flag,
	adminSanctionsArea: Scale,
	adminPaymentsArea: Landmark,
	adminTaxArea: Percent,
	adminMachinesArea: ServerIcon,
	adminListingsArea: Cpu,
	adminEdgesArea: Connections,
	adminSettingsArea: Settings,
	adminSettings: Settings,
	adminSettingsMarketplace: Store,
	adminSettingsNetwork: Globe,
	adminSettingsMachines: SlidersHorizontal,
	adminSettingsOperations: Activity,
	adminAlerts: BellRing,
	adminOrganizations: Users,
	adminQuotaRequests: Gauge,
	adminUsers: User,
	adminMachines: ServerIcon,
	adminListings: Cpu,
	adminListingReviews: ListChecks,
	adminHostVerifications: BadgeCheck,
	adminBannedHardware: ShieldBan,
	adminEdges: Connections,
	adminCutovers: RefreshCw,
	adminAbuse: Flag,
	adminAbuseCases: ShieldAlert,
	adminRefunds: ReceiptText,
	adminSettlement: Landmark,
	adminEarningsPostings: HandCoins,
	adminEarningsReductions: CircleMinus,
	adminSanctionsCases: Scale,
	adminSanctionsLists: ListFilter,
	adminOfacReports: FileText,
	adminTaxYears: FileSpreadsheet,
	adminVatPayments: Percent,
} satisfies Record<DashboardNavigationItemId, IconComponent>;
