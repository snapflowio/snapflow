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
import {
	AUTO_TOP_UP_SET_EVENT,
	PAYER_EVENT_KINDS,
} from '../constants/escrow.constants';
import { SanctionedWalletRole } from '../enums/sanctioned-wallet-role.enum';
import { SanctionsStatus } from '../enums/sanctions-status.enum';
import { TeamWalletOwnerStatus } from '../enums/team-wallet-owner-status.enum';
import type { EscrowIdentity } from '../types/escrow.types';
import type { SanctionedWallet } from '../types/sanctions.types';

const PAYOUT_WALLET_COLUMNS = `wallet."organizationId", ? AS role, wallet.address`;

const LISTED_SQL = `EXISTS (
	SELECT 1 FROM "sanctioned_address" listed
	WHERE listed.address = lower(wallet.address)
)`;

const PAYER_SQL = `lower(event.args->>'payer')`;

export function rescreenPayoutWallets(
	manager: EntityManager
): Promise<SanctionedWallet[]> {
	return manager.execute<SanctionedWallet[]>(
		`WITH screened AS (
			UPDATE "payment_wallet" wallet
			SET "sanctionsStatus" = CASE WHEN ${LISTED_SQL} THEN ? ELSE ? END,
				"sanctionsCheckedAt" = transaction_timestamp()
			WHERE wallet."sanctionsStatus" <> ?
			RETURNING wallet."organizationId", wallet.address, wallet."sanctionsStatus"
		)
		SELECT "organizationId", ? AS role, address
		FROM screened
		WHERE "sanctionsStatus" = ?
		ORDER BY "organizationId"`,
		[
			SanctionsStatus.BLOCKED,
			SanctionsStatus.CLEAR,
			SanctionsStatus.BLOCKED,
			SanctionedWalletRole.PAYOUT_WALLET,
			SanctionsStatus.BLOCKED,
		]
	);
}

export async function blockedPayoutWallets(
	manager: EntityManager,
	addresses: readonly Address[]
): Promise<SanctionedWallet[]> {
	if (addresses.length === 0) return [];
	return manager.execute<SanctionedWallet[]>(
		`SELECT ${PAYOUT_WALLET_COLUMNS}
		FROM "payment_wallet" wallet
		WHERE wallet."sanctionsStatus" = ?
		  AND lower(wallet.address) = ANY(ARRAY[?]::varchar[])
		ORDER BY wallet."organizationId"`,
		[
			SanctionedWalletRole.PAYOUT_WALLET,
			SanctionsStatus.BLOCKED,
			addresses.map((address) => address.toLowerCase()),
		]
	);
}

export async function teamPayersAmong(
	manager: EntityManager,
	escrow: EscrowIdentity,
	addresses: readonly Address[]
): Promise<SanctionedWallet[]> {
	if (addresses.length === 0) return [];
	return manager.execute<SanctionedWallet[]>(
		`SELECT DISTINCT event."customerOrganizationId" AS "organizationId",
			CASE WHEN event.kind = ? THEN ? ELSE ? END AS role,
			${PAYER_SQL} AS address
		FROM escrow_event event
		WHERE event."chainId" = ? AND event."contractAddress" = ?
		  AND event.kind = ANY(ARRAY[?]::varchar[])
		  AND event."customerOrganizationId" IS NOT NULL
		  AND ${PAYER_SQL} = ANY(ARRAY[?]::varchar[])
		ORDER BY "organizationId", address`,
		[
			AUTO_TOP_UP_SET_EVENT,
			SanctionedWalletRole.AUTO_TOP_UP_PAYER,
			SanctionedWalletRole.DEPOSIT_PAYER,
			escrow.chainId,
			escrow.contractAddress,
			PAYER_EVENT_KINDS,
			addresses.map((address) => address.toLowerCase()),
		]
	);
}

export async function sanctionedAmong(
	manager: EntityManager,
	addresses: readonly Address[]
): Promise<Set<string>> {
	if (addresses.length === 0) return new Set();
	const rows = await manager.execute<{ address: string }[]>(
		`SELECT address FROM "sanctioned_address"
		WHERE address = ANY(ARRAY[?]::varchar[])`,
		[[...new Set(addresses.map((address) => address.toLowerCase()))]]
	);
	return new Set(rows.map(({ address }) => address));
}

export async function teamOwnWalletSanctioned(
	manager: EntityManager,
	escrow: EscrowIdentity,
	organizationId: string
): Promise<boolean> {
	const rows = await manager.execute<{ sanctioned: number }[]>(
		`WITH team_addresses AS (
			SELECT lower(wallet."safeAddress") AS address
			FROM team_wallet wallet
			WHERE wallet."chainId" = ? AND wallet."organizationId" = ?
			UNION
			SELECT lower(owner."signerAddress")
			FROM team_wallet_owner owner
			JOIN team_wallet wallet ON wallet.id = owner."teamWalletId"
			WHERE wallet."chainId" = ? AND wallet."organizationId" = ?
			  AND owner.status <> ?
			UNION
			SELECT lower(payout.address)
			FROM payment_wallet payout
			WHERE payout."organizationId" = ?
		)
		SELECT 1 AS sanctioned
		FROM team_addresses
		JOIN "sanctioned_address" listed ON listed.address = team_addresses.address
		UNION ALL
		SELECT 1 FROM payment_wallet payout
		WHERE payout."organizationId" = ? AND payout."sanctionsStatus" = ?
		LIMIT 1`,
		[
			escrow.chainId,
			organizationId,
			escrow.chainId,
			organizationId,
			TeamWalletOwnerStatus.REMOVED,
			organizationId,
			organizationId,
			SanctionsStatus.BLOCKED,
		]
	);
	return rows.length > 0;
}
