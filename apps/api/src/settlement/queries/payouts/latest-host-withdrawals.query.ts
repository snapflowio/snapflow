/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { SupplierAccount } from '../../entities/payouts/supplier-account.entity';
import type { SettlementTransaction } from '../../entities/settlement-transaction.entity';
import { SettlementTransactionKind } from '../../enums/settlement-transaction-kind.enum';
import { SettlementTransactionStatus } from '../../enums/settlement-transaction-status.enum';
import type { EscrowIdentity } from '../../types/escrow.types';

type LatestWithdrawalRow = Pick<SupplierAccount, 'hostAddress'> &
	Pick<SettlementTransaction, 'status'> & { recorded: boolean };

export type LatestHostWithdrawal = Omit<LatestWithdrawalRow, 'hostAddress'>;

export async function latestHostWithdrawals(
	manager: EntityManager,
	payouts: EscrowIdentity,
	organizationId: string,
	since: Date
): Promise<Map<LatestWithdrawalRow['hostAddress'], LatestHostWithdrawal>> {
	const rows = await manager.execute<LatestWithdrawalRow[]>(
		`SELECT DISTINCT ON (sent."hostAddress") sent."hostAddress", sent.status,
			EXISTS (
				SELECT 1 FROM host_withdrawal paid
				WHERE paid."hostAddress" = sent."hostAddress" AND paid."transactionId" = sent.id
			) AS recorded
		 FROM settlement_transaction sent
		 JOIN supplier_account account
		   ON account."chainId" = sent."chainId" AND account."hostAddress" = sent."hostAddress"
		 WHERE account."chainId" = ? AND account."contractAddress" = ?
		   AND account."hostOrganizationId" = ? AND sent.kind = ?
		   AND (sent.status = ? OR sent."sentAt" >= ?)
		 ORDER BY sent."hostAddress", sent."sentAt" DESC`,
		[
			payouts.chainId,
			payouts.contractAddress,
			organizationId,
			SettlementTransactionKind.HOST_WITHDRAWAL,
			SettlementTransactionStatus.PENDING,
			since,
		]
	);
	return new Map(
		rows.map(({ hostAddress, ...latest }) => [hostAddress, latest])
	);
}
