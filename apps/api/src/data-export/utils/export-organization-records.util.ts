/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { MachinePublicAddress } from '../../abuse/entities/machine-public-address.entity';
import { BillingLineItem } from '../../billing/entities/billing-line-item.entity';
import { Machine } from '../../machine/entities/machine.entity';
import { OrganizationQuotaIncreaseRequest } from '../../organization/entities/organization-quota-increase-request.entity';
import { HostPayoutRegistration } from '../../settlement/entities/payouts/host-payout-registration.entity';
import { HostWithdrawal } from '../../settlement/entities/payouts/host-withdrawal.entity';
import { TeamWallet } from '../../settlement/entities/wallets/team-wallet.entity';
import { WalletTransaction } from '../../settlement/entities/wallets/wallet-transaction.entity';
import { CREATED_ORDER } from '../constants/data-export.constants';
import { exportComplianceRecords } from './export-compliance-records.util';
import { exportRows, exportRowsInPages } from './export-rows.util';

async function organizationMachineIds(
	manager: EntityManager,
	organizationId: string
): Promise<string[]> {
	const machines = await manager.find(
		Machine,
		{ organizationId },
		{ fields: ['id'] }
	);
	return machines.map(({ id }) => id);
}

async function organizationTeamWalletIds(
	manager: EntityManager,
	organizationId: string
): Promise<string[]> {
	const wallets = await manager.find(
		TeamWallet,
		{ organizationId },
		{ fields: ['id'] }
	);
	return wallets.map(({ id }) => id);
}

export async function exportOrganizationRecords(
	manager: EntityManager,
	organizationId: string
) {
	const machineId = {
		$in: await organizationMachineIds(manager, organizationId),
	};
	const teamWalletId = {
		$in: await organizationTeamWalletIds(manager, organizationId),
	};
	return {
		...(await exportComplianceRecords(manager, organizationId)),
		machineLocations: exportRows(manager, Machine, { organizationId }, [
			'id',
			'country',
			'region',
			'city',
			'latitude',
			'longitude',
		]),
		machinePublicAddresses: exportRows(
			manager,
			MachinePublicAddress,
			{ machineId },
			['machineId', 'address', 'firstSeenAt', 'lastSeenAt']
		),
		payoutRegistrations: exportRows(
			manager,
			HostPayoutRegistration,
			{ machineId },
			[
				'machineId',
				'hostAddress',
				'payoutAddress',
				'status',
				'settledAt',
				'createdAt',
			]
		),
		hostWithdrawals: exportRowsInPages(
			manager,
			HostWithdrawal,
			{ hostOrganizationId: organizationId },
			[
				'id',
				'hostAddress',
				'payoutAddress',
				'amountMicroUsd',
				'relayFeeMicroUsd',
				'source',
				'txHash',
				'blockTime',
				'createdAt',
			],
			CREATED_ORDER
		),
		walletTransactions: exportRowsInPages(
			manager,
			WalletTransaction,
			{ teamWalletId },
			[
				'id',
				'submittedByUserId',
				'signerAddress',
				'to',
				'safeTxHash',
				'feeMicroUsd',
				'feePaidMicroUsd',
				'status',
				'transactionHash',
				'settledAt',
				'createdAt',
			],
			CREATED_ORDER
		),
		usage: exportRowsInPages(
			manager,
			BillingLineItem,
			{
				$or: [
					{ customerOrganizationId: organizationId },
					{ hostOrganizationId: organizationId },
				],
			},
			[
				'id',
				'customerOrganizationId',
				'hostOrganizationId',
				'workloadId',
				'machineId',
				'resourceSku',
				'periodStart',
				'periodEnd',
				'quantities',
				'amountMicroUsd',
				'supplyCostMicroUsd',
				'createdAt',
			],
			CREATED_ORDER
		),
		quotaRequests: exportRows(
			manager,
			OrganizationQuotaIncreaseRequest,
			{ organizationId },
			[
				'requestedBy',
				'requestedCpu',
				'requestedMemory',
				'requestedDisk',
				'requestedGpu',
				'useCase',
				'status',
				'decisionReason',
				'reviewedAt',
				'createdAt',
			]
		),
	};
}
