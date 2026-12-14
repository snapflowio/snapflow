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
import { MicroUsd } from '../../common/values/micro-usd.value';
import type { EscrowIdentity } from '../types/escrow.types';
import { customerOutstanding } from './customer-outstanding.query';
import { sanctionsHeldMicroUsd } from './sanctions-hold.query';

export interface EscrowFunding {
	walletAddress: Address | null;
	walletReady: boolean;
	freeMicroUsd: MicroUsd;
	pendingWithdrawalMicroUsd: MicroUsd;
	frozenMicroUsd: MicroUsd;
	outstandingMicroUsd: MicroUsd;
	sanctionsHeldMicroUsd: MicroUsd;
	spendableMicroUsd: MicroUsd;
}

export async function escrowFunding(
	manager: EntityManager,
	escrow: EscrowIdentity,
	organizationId: string,
	chainNow: Date
): Promise<EscrowFunding> {
	const [row] = await manager.execute<
		{
			address: Address;
			blocked: boolean;
			free: string;
			pending: string;
			frozen: string;
		}[]
	>(
		`SELECT wallet."safeAddress" AS address,
			COALESCE(account."blockedUntil" > ?, false) AS blocked,
			COALESCE(account."freeMicroUsd", 0)::text AS free,
			COALESCE(account."pendingMicroUsd", 0)::text AS pending,
			COALESCE(account."frozenMicroUsd", 0)::text AS frozen
		 FROM team_wallet wallet
		 LEFT JOIN escrow_account account
			ON account."chainId" = wallet."chainId" AND account."contractAddress" = ?
		   AND account.address = wallet."safeAddress"
		 WHERE wallet."chainId" = ? AND wallet."organizationId" = ?`,
		[chainNow, escrow.contractAddress, escrow.chainId, organizationId]
	);
	if (!row) {
		return {
			walletAddress: null,
			walletReady: false,
			freeMicroUsd: MicroUsd.ZERO,
			pendingWithdrawalMicroUsd: MicroUsd.ZERO,
			frozenMicroUsd: MicroUsd.ZERO,
			outstandingMicroUsd: MicroUsd.ZERO,
			sanctionsHeldMicroUsd: MicroUsd.ZERO,
			spendableMicroUsd: MicroUsd.ZERO,
		};
	}
	const free = MicroUsd.parse(row.free);
	const outstanding = MicroUsd.of(
		await customerOutstanding(manager, escrow, row.address)
	);
	const sanctionsHeld = await sanctionsHeldMicroUsd(
		manager,
		escrow,
		row.address
	);
	return {
		walletAddress: row.address,
		walletReady: !row.blocked,
		freeMicroUsd: free,
		pendingWithdrawalMicroUsd: MicroUsd.parse(row.pending),
		frozenMicroUsd: MicroUsd.parse(row.frozen),
		outstandingMicroUsd: outstanding,
		sanctionsHeldMicroUsd: sanctionsHeld,
		spendableMicroUsd: row.blocked
			? MicroUsd.ZERO
			: free.subtract(outstanding).subtract(sanctionsHeld).nonnegative(),
	};
}
