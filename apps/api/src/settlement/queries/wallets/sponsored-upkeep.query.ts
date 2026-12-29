/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { addDays } from '../../../common/utils/time.util';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import {
	SPONSORED_UPKEEP,
	SPONSORED_WALLET_FEE_MICRO_USD,
} from '../../constants/team-wallet.constants';
import { WalletTransaction } from '../../entities/wallets/wallet-transaction.entity';
import { WalletTransactionStatus } from '../../enums/wallets/wallet-transaction-status.enum';

export async function sponsoredUpkeepLeft(
	manager: EntityManager,
	teamWalletId: string
): Promise<boolean> {
	const sponsored = await manager.count(WalletTransaction, {
		teamWalletId,
		recoveryOwnerAddress: null,
		feeMicroUsd: SPONSORED_WALLET_FEE_MICRO_USD,
		createdAt: {
			$gte: addDays(await databaseNow(manager), -SPONSORED_UPKEEP.WINDOW_DAYS),
		},
		$or: [
			{ transactionHash: { $ne: null } },
			{ status: WalletTransactionStatus.QUEUED },
		],
	});
	return sponsored < SPONSORED_UPKEEP.TRANSACTIONS_PER_WINDOW;
}
