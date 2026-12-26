/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { SPONSORED_WALLET_FEE_MICRO_USD } from '../../constants/team-wallet.constants';
import { WalletTransaction } from '../../entities/wallets/wallet-transaction.entity';

export async function sponsoredRecoveryRelayed(
	manager: EntityManager,
	teamWalletId: string,
	exceptTransactionId: string | null = null
): Promise<boolean> {
	const relayed = await manager.count(WalletTransaction, {
		teamWalletId,
		...(exceptTransactionId === null
			? {}
			: { id: { $ne: exceptTransactionId } }),
		recoveryOwnerAddress: { $ne: null },
		feeMicroUsd: SPONSORED_WALLET_FEE_MICRO_USD,
		transactionHash: { $ne: null },
	});
	return relayed > 0;
}
