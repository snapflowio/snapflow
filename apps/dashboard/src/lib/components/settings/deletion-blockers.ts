/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	AccountDeletionBlockers,
	HeldFund,
	LiveOrganizationResource,
	OrganizationDeletionBlockers,
} from '@snapflow/api-client';
import { formatDate } from '#lib/utils/format.ts';

const LIVE_RESOURCE_STEP = {
	projects: 'Delete the remaining projects and their services',
	sandboxes: 'Delete the remaining sandboxes',
	workloads: 'Wait until the remaining apps and builds have stopped',
	snapshots: 'Delete the remaining snapshots',
	volumes: 'Delete the remaining volumes',
	machines: 'Decommission the remaining machines',
	registries: 'Remove the remaining registries',
	secrets: 'Delete the remaining secrets',
	exposures: 'Remove the remaining previews and exposures',
	destinations: 'Delete the remaining backup destinations',
	git_providers: 'Delete the remaining git providers',
	ssh_keys: 'Delete the remaining SSH keys',
} as const satisfies Record<LiveOrganizationResource, string>;

const HELD_FUND_STEP = {
	escrow_balance: 'Withdraw the escrow balance',
	open_payment_channels: 'Let pending charges settle from your balance',
	host_earnings: 'Withdraw the remaining host earnings',
	host_earnings_unpinned:
		'Set a payout address so the remaining host earnings can be paid out',
	account_suspended: 'Wait for the payment suspension to end',
	refund_pending: 'Wait for Snapflow to pay the pending refund',
	sanctions_case_open: 'Wait for Snapflow to finish checking your details',
	ledger_credit: 'Wait for Snapflow to refund the billing credit it owes you',
	wallet_usdc: 'Move the USDC out of your wallet',
} as const satisfies Record<HeldFund, string>;

function liveResourceSteps(
	blockers: OrganizationDeletionBlockers | AccountDeletionBlockers
): string[] {
	const { liveResources } = blockers;
	if (
		liveResources.length > 0 &&
		'resourcesDeletedAt' in blockers &&
		blockers.resourcesDeletedAt
	) {
		return [
			`Your contract has ended. Snapflow deletes the remaining resources on ${formatDate(blockers.resourcesDeletedAt)}, then the account`,
		];
	}
	return liveResources.map((resource) => LIVE_RESOURCE_STEP[resource]);
}

export function deletionSteps(
	blockers: OrganizationDeletionBlockers | AccountDeletionBlockers
): string[] {
	const sharedOrganizations =
		'sharedOrganizations' in blockers ? blockers.sharedOrganizations : [];
	return [
		...sharedOrganizations.map(
			(name) => `Transfer ownership of ${name} or delete it`
		),
		...liveResourceSteps(blockers),
		...blockers.heldFunds.map((fund) => HELD_FUND_STEP[fund]),
	];
}
