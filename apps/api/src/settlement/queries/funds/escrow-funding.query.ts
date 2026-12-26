/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { Address } from 'viem';
import { MicroUsd } from '../../../common/values/micro-usd.value';
import type { EscrowIdentity } from '../../types/escrow.types';
import { customerCredit } from '../channels/customer-credit.query';
import { customerOutstanding } from '../vouchers/customer-outstanding.query';

export interface EscrowFunding {
	walletAddress: Address | null;
	walletReady: boolean;
	freeMicroUsd: MicroUsd;
	pendingWithdrawalMicroUsd: MicroUsd;
	outstandingMicroUsd: MicroUsd;
	creditMicroUsd: MicroUsd;
	spendableMicroUsd: MicroUsd;
}

const NO_FUNDING: Omit<EscrowFunding, 'walletAddress'> = {
	walletReady: false,
	freeMicroUsd: MicroUsd.ZERO,
	pendingWithdrawalMicroUsd: MicroUsd.ZERO,
	outstandingMicroUsd: MicroUsd.ZERO,
	creditMicroUsd: MicroUsd.ZERO,
	spendableMicroUsd: MicroUsd.ZERO,
};

export async function escrowFunding(
	manager: EntityManager,
	escrow: EscrowIdentity,
	organizationId: string,
	chainNow: Date
): Promise<EscrowFunding> {
	const [row] = await manager.execute<
		{
			address: Address;
			suspended: boolean;
			free: string;
			pending: string;
		}[]
	>(
		`SELECT wallet."safeAddress" AS address,
			COALESCE(account."suspensionEndsAt" > ?, false) AS suspended,
			COALESCE(account."freeMicroUsd", 0)::text AS free,
			COALESCE(account."pendingMicroUsd", 0)::text AS pending
		 FROM team_wallet wallet
		 LEFT JOIN escrow_account account
			ON account."chainId" = wallet."chainId" AND account."contractAddress" = ?
		   AND account.address = wallet."safeAddress"
		 WHERE wallet."chainId" = ? AND wallet."organizationId" = ?`,
		[chainNow, escrow.contractAddress, escrow.chainId, organizationId]
	);
	if (!row) return { ...NO_FUNDING, walletAddress: null };
	const free = MicroUsd.parse(row.free);
	const outstanding = MicroUsd.of(
		await customerOutstanding(manager, escrow, row.address)
	);
	const credit = MicroUsd.of(
		await customerCredit(manager, escrow, row.address)
	);
	return {
		walletAddress: row.address,
		walletReady: !row.suspended,
		freeMicroUsd: free,
		pendingWithdrawalMicroUsd: MicroUsd.parse(row.pending),
		outstandingMicroUsd: outstanding,
		creditMicroUsd: credit,
		spendableMicroUsd: row.suspended
			? MicroUsd.ZERO
			: free.add(credit).subtract(outstanding).nonnegative(),
	};
}
