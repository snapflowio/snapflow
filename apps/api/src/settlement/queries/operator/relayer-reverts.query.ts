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
import { SettlementTransactionStatus } from '../../enums/settlement-transaction-status.enum';

const HOST_REVERTS_SQL = `SELECT COUNT(*)::int AS reverts
	FROM settlement_transaction
	WHERE "chainId" = ? AND "hostAddress" = ? AND status = ? AND "settledAt" >= ?`;

const WALLET_REVERTS_SQL = `SELECT COUNT(*)::int AS reverts
	FROM settlement_transaction relayed
	JOIN wallet_transaction relayed_wallet
	  ON relayed_wallet.id = relayed."walletTransactionId"
	JOIN wallet_transaction subject
	  ON subject."teamWalletId" = relayed_wallet."teamWalletId"
	WHERE relayed."chainId" = ? AND subject.id = ? AND relayed.status = ? AND relayed."settledAt" >= ?`;

interface RevertCountRow {
	reverts: number;
}

async function count(
	manager: EntityManager,
	sql: string,
	params: readonly unknown[]
): Promise<number> {
	const [row] = await manager.execute<RevertCountRow[]>(sql, [...params]);
	return row?.reverts ?? 0;
}

export function recentHostReverts(
	manager: EntityManager,
	chainId: number,
	hostAddress: Address,
	since: Date
): Promise<number> {
	return count(manager, HOST_REVERTS_SQL, [
		chainId,
		hostAddress,
		SettlementTransactionStatus.REVERTED,
		since,
	]);
}

export function recentWalletReverts(
	manager: EntityManager,
	chainId: number,
	walletTransactionId: string,
	since: Date
): Promise<number> {
	return count(manager, WALLET_REVERTS_SQL, [
		chainId,
		walletTransactionId,
		SettlementTransactionStatus.REVERTED,
		since,
	]);
}
