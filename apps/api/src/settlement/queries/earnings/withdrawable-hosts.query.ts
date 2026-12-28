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
import { parseDatabaseTimestamp } from '../../../infra/database/utils/database-time.util';
import type { PaymentWallet } from '../../entities/wallets/payment-wallet.entity';
import { SettlementTransactionKind } from '../../enums/settlement-transaction-kind.enum';
import { SettlementTransactionStatus } from '../../enums/settlement-transaction-status.enum';
import type { EscrowIdentity } from '../../types/escrow.types';
import type { ProjectedPayout } from '../../utils/payouts/effective-payout.util';
import { readyWalletAddress } from '../payouts/payout-wallet.query';

export interface WithdrawableHostCursor {
	hostOrganizationId: string;
	hostAddress: Address;
}

export interface WithdrawableHost
	extends ProjectedPayout,
		WithdrawableHostCursor {
	payoutWallet: Address | null;
}

interface WithdrawableHostRow
	extends Omit<WithdrawableHost, 'pendingEffectiveAt' | 'payoutWallet'> {
	pendingEffectiveAt: unknown;
	walletAddress: PaymentWallet['address'];
	walletSanctionsStatus: PaymentWallet['sanctionsStatus'];
}

const HOSTS_WITHOUT_PENDING_WITHDRAWAL_SQL = `SELECT account."hostAddress", account."hostOrganizationId", account."payoutAddress",
			account."pendingPayoutAddress", account."pendingEffectiveAt",
			wallet.address AS "walletAddress", wallet."sanctionsStatus" AS "walletSanctionsStatus"
		 FROM supplier_account account
		 JOIN payment_wallet wallet ON wallet."organizationId" = account."hostOrganizationId"
		 WHERE account."chainId" = ? AND account."contractAddress" = ?
		   AND NOT EXISTS (
			SELECT 1 FROM settlement_transaction sent
			WHERE sent."chainId" = account."chainId" AND sent."hostAddress" = account."hostAddress"
			  AND sent.kind = ? AND sent.status = ?
		   )`;

function withoutPendingWithdrawalParams(payouts: EscrowIdentity) {
	return [
		payouts.chainId,
		payouts.contractAddress,
		SettlementTransactionKind.HOST_WITHDRAWAL,
		SettlementTransactionStatus.PENDING,
	];
}

function toWithdrawableHost({
	walletAddress,
	walletSanctionsStatus,
	pendingEffectiveAt,
	...row
}: WithdrawableHostRow): WithdrawableHost {
	return {
		...row,
		pendingEffectiveAt:
			pendingEffectiveAt === null
				? null
				: parseDatabaseTimestamp(pendingEffectiveAt),
		payoutWallet: readyWalletAddress({
			address: walletAddress,
			sanctionsStatus: walletSanctionsStatus,
		}),
	};
}

export async function autoWithdrawableHosts(
	manager: EntityManager,
	payouts: EscrowIdentity,
	minimumMicroUsd: bigint,
	after: WithdrawableHostCursor | null,
	limit: number
): Promise<WithdrawableHost[]> {
	const startedOrganizationId = after?.hostOrganizationId ?? null;
	const rows = await manager.execute<WithdrawableHostRow[]>(
		`${HOSTS_WITHOUT_PENDING_WITHDRAWAL_SQL}
		   AND account."availableMicroUsd" > 0
		   AND (?::uuid IS NULL
			OR (account."hostOrganizationId", account."hostAddress") > (?::uuid, ?))
		   AND (account."hostOrganizationId" = ?::uuid OR (
			SELECT SUM(peer."availableMicroUsd") FROM supplier_account peer
			WHERE peer."chainId" = account."chainId"
			  AND peer."contractAddress" = account."contractAddress"
			  AND peer."hostOrganizationId" = account."hostOrganizationId"
		   ) >= ?)
		 ORDER BY account."hostOrganizationId" ASC, account."hostAddress" ASC
		 LIMIT ?`,
		[
			...withoutPendingWithdrawalParams(payouts),
			startedOrganizationId,
			startedOrganizationId,
			after?.hostAddress ?? null,
			startedOrganizationId,
			minimumMicroUsd.toString(),
			limit,
		]
	);
	return rows.map(toWithdrawableHost);
}

export async function requestedWithdrawableHosts(
	manager: EntityManager,
	payouts: EscrowIdentity,
	organizationId: string,
	minimumMicroUsd: bigint,
	limit: number
): Promise<WithdrawableHost[]> {
	const rows = await manager.execute<WithdrawableHostRow[]>(
		`${HOSTS_WITHOUT_PENDING_WITHDRAWAL_SQL}
		   AND account."hostOrganizationId" = ? AND account."availableMicroUsd" >= ?
		 ORDER BY account."hostAddress" ASC
		 LIMIT ?`,
		[
			...withoutPendingWithdrawalParams(payouts),
			organizationId,
			minimumMicroUsd.toString(),
			limit,
		]
	);
	return rows.map(toWithdrawableHost);
}
