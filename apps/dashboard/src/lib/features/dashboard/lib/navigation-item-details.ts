/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { IconComponent } from '#lib/components/icons/icon-component.ts';
import {
	type OrganizationAccess,
	type OrganizationPermission,
	SANDBOX_ACCESS,
	SNAPSHOT_ACCESS,
} from '#lib/features/organizations/lib/organization-permission.ts';
import Activity from '~icons/keyline-icons/activity-two-tone';
import AppWindowTerminal from '~icons/keyline-icons/app-window-terminal-two-tone';
import Archive from '~icons/keyline-icons/archive-two-tone';
import ArrowLeftRight from '~icons/keyline-icons/arrow-left-right-two-tone';
import BadgeCheck from '~icons/keyline-icons/badge-check-two-tone';
import BellRing from '~icons/keyline-icons/bell-ring-two-tone';
import Bell from '~icons/keyline-icons/bell-two-tone';
import Calculator from '~icons/keyline-icons/calculator-two-tone';
import CircleMinus from '~icons/keyline-icons/circle-minus-two-tone';
import CloudUpload from '~icons/keyline-icons/cloud-upload-two-tone';
import Container from '~icons/keyline-icons/container-two-tone';
import Cpu from '~icons/keyline-icons/cpu-two-tone';
import CreditCard from '~icons/keyline-icons/credit-card-two-tone';
import Database from '~icons/keyline-icons/database-two-tone';
import FileSpreadsheet from '~icons/keyline-icons/file-spreadsheet-two-tone';
import FileText from '~icons/keyline-icons/file-text-two-tone';
import SanctionsList from '~icons/keyline-icons/file-text-two-tone';
import Flag from '~icons/keyline-icons/flag-two-tone';
import Folder from '~icons/keyline-icons/folder-two-tone';
import Gauge from '~icons/keyline-icons/gauge-two-tone';
import GitBranch from '~icons/keyline-icons/git-branch-two-tone';
import Globe from '~icons/keyline-icons/globe-two-tone';
import HandCoins from '~icons/keyline-icons/hand-coins-two-tone';
import History from '~icons/keyline-icons/history-two-tone';
import House from '~icons/keyline-icons/house-two-tone';
import IdCard from '~icons/keyline-icons/id-card-two-tone';
import ImageUp from '~icons/keyline-icons/image-two-tone';
import KeyRound from '~icons/keyline-icons/key-round-two-tone';
import KeySquare from '~icons/keyline-icons/key-square-two-tone';
import Key from '~icons/keyline-icons/key-two-tone';
import Landmark from '~icons/keyline-icons/landmark-two-tone';
import Layers from '~icons/keyline-icons/layers-two-tone';
import LayoutDashboard from '~icons/keyline-icons/layout-dashboard-two-tone';
import Lifebuoy from '~icons/keyline-icons/lifebuoy-two-tone';
import ListChecks from '~icons/keyline-icons/list-checks-two-tone';
import ListOrdered from '~icons/keyline-icons/list-ordered-two-tone';
import Lock from '~icons/keyline-icons/lock-two-tone';
import Mail from '~icons/keyline-icons/mail-two-tone';
import Percent from '~icons/keyline-icons/percent-two-tone';
import Receipt from '~icons/keyline-icons/receipt-two-tone';
import RefreshCw from '~icons/keyline-icons/refresh-cw-two-tone';
import Rocket from '~icons/keyline-icons/rocket-two-tone';
import Scale from '~icons/keyline-icons/scale-two-tone';
import ServerIcon from '~icons/keyline-icons/server-two-tone';
import Settings from '~icons/keyline-icons/settings-two-tone';
import ShieldAlert from '~icons/keyline-icons/shield-alert-two-tone';
import ShieldCheck from '~icons/keyline-icons/shield-check-two-tone';
import ShieldQuestion from '~icons/keyline-icons/shield-question-two-tone';
import ShieldX from '~icons/keyline-icons/shield-x-two-tone';
import SlidersHorizontal from '~icons/keyline-icons/sliders-horizontal-two-tone';
import Store from '~icons/keyline-icons/store-two-tone';
import Tags from '~icons/keyline-icons/tags-two-tone';
import User from '~icons/keyline-icons/user-two-tone';
import Users from '~icons/keyline-icons/users-two-tone';
import WalletIcon from '~icons/keyline-icons/wallet-two-tone';
import Webhook from '~icons/keyline-icons/webhook-two-tone';
import Workflow from '~icons/keyline-icons/workflow-two-tone';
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
	home: House,
	projects: Folder,
	services: Layers,
	domains: Globe,
	backups: Archive,
	deployments: Rocket,
	deploymentsList: Rocket,
	deploymentsQueue: ListOrdered,
	sandboxes: AppWindowTerminal,
	listings: Cpu,
	snapshots: ImageUp,
	volumes: Database,
	registries: Container,
	secrets: Key,
	machines: ServerIcon,
	hostPricing: Calculator,
	wallet: WalletIcon,
	walletKeys: KeyRound,
	walletRecovery: Lifebuoy,
	walletActivity: History,
	audit: ShieldCheck,
	members: Users,
	billing: CreditCard,
	billingOverview: LayoutDashboard,
	billingProjectUsage: Folder,
	billingSandboxUsage: AppWindowTerminal,
	billingTransactions: ArrowLeftRight,
	billingStatements: Receipt,
	earnings: HandCoins,
	hostProfile: IdCard,
	settings: Settings,
	settingsArea: Settings,
	account: User,
	accountSecurity: Lock,
	accountCheck: ShieldQuestion,
	invitations: Mail,
	settingsDefaults: SlidersHorizontal,
	settingsLimits: Gauge,
	settingsBilling: Receipt,
	settingsApiKeys: KeyRound,
	settingsWebhooks: Webhook,
	settingsTags: Tags,
	settingsNotifications: Bell,
	settingsDestinations: CloudUpload,
	settingsGitProviders: GitBranch,
	settingsSshKeys: KeySquare,
	adminArea: ShieldCheck,
	adminOrganizationsArea: Users,
	adminAbuseArea: Flag,
	adminSanctionsArea: Scale,
	adminPaymentsArea: Landmark,
	adminTaxArea: Percent,
	adminMachinesArea: ServerIcon,
	adminListingsArea: Cpu,
	adminEdgesArea: Workflow,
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
	adminBannedHardware: ShieldX,
	adminEdges: Workflow,
	adminCutovers: RefreshCw,
	adminAbuse: Flag,
	adminAbuseCases: ShieldAlert,
	adminRefunds: Receipt,
	adminSettlement: Landmark,
	adminEarningsPostings: HandCoins,
	adminEarningsReductions: CircleMinus,
	adminSanctionsCases: Scale,
	adminSanctionsLists: SanctionsList,
	adminOfacReports: FileText,
	adminTaxYears: FileSpreadsheet,
	adminVatPayments: Percent,
} satisfies Record<DashboardNavigationItemId, IconComponent>;
