/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { WalletTransaction } from '../../entities/wallets/wallet-transaction.entity';
import { WalletTransactionStatus } from '../../enums/wallets/wallet-transaction-status.enum';

const NEXT_QUEUED_PER_WALLET_SQL = `SELECT candidate.id
	FROM (
		SELECT DISTINCT ON (queued."teamWalletId") queued.id, queued."relayAttemptedAt"
		FROM wallet_transaction queued
		WHERE queued.status = ?
		  AND NOT EXISTS (
			SELECT 1 FROM wallet_transaction sent
			WHERE sent."teamWalletId" = queued."teamWalletId" AND sent.status = ?
		  )
		ORDER BY queued."teamWalletId", queued."safeNonce", queued."createdAt"
	) candidate
	ORDER BY candidate."relayAttemptedAt" ASC NULLS FIRST, candidate.id
	LIMIT ?`;

export function nextQueuedWalletTransactions(
	manager: EntityManager,
	limit: number
): Promise<Pick<WalletTransaction, 'id'>[]> {
	return manager.execute<Pick<WalletTransaction, 'id'>[]>(
		NEXT_QUEUED_PER_WALLET_SQL,
		[WalletTransactionStatus.QUEUED, WalletTransactionStatus.SENT, limit]
	);
}
