/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { Address, Hex } from 'viem';
import { parseDatabaseTimestamp } from '../../../infra/database/utils/database-time.util';
import type { EscrowIdentity } from '../../types/escrow.types';
import type { ClaimFailure } from '../../utils/escrow/claim-failure.util';

export interface CollectibleChannel {
	paymentChannelId: string;
	customerOrganizationId: string;
	customerAddress: Address;
	salt: Hex;
	voucherId: string;
	cumulativeMicroUsd: bigint;
	timestamp: Date;
	metadata: Hex;
	signature: Hex;
	signerAddress: Address;
	unclaimedMicroUsd: bigint;
	suspensionEndsAt: Date | null;
	claimError: ClaimFailure | null;
}

interface CollectibleRow
	extends Omit<
		CollectibleChannel,
		| 'cumulativeMicroUsd'
		| 'unclaimedMicroUsd'
		| 'timestamp'
		| 'suspensionEndsAt'
	> {
	cumulativeMicroUsd: string;
	unclaimedMicroUsd: string;
	timestamp: unknown;
	suspensionEndsAt: unknown;
}

export async function collectibleChannels(
	manager: EntityManager,
	escrow: EscrowIdentity
): Promise<CollectibleChannel[]> {
	const rows = await manager.execute<CollectibleRow[]>(
		`SELECT channel.id AS "paymentChannelId", channel."customerOrganizationId",
			channel."customerAddress", channel.salt, voucher.id AS "voucherId",
			voucher."cumulativeMicroUsd"::text AS "cumulativeMicroUsd", voucher.timestamp,
			voucher.metadata, voucher.signature, voucher."signerAddress",
			(voucher."cumulativeMicroUsd" - channel."claimedMicroUsd" - channel."writtenOffMicroUsd")::text AS "unclaimedMicroUsd",
			account."suspensionEndsAt", channel."claimError"
		 FROM payment_channel channel
		 JOIN payment_voucher voucher ON voucher.id = channel."latestVoucherId"
		 LEFT JOIN escrow_account account
			ON account."chainId" = channel."chainId"
			AND account."contractAddress" = channel."contractAddress"
			AND account.address = channel."customerAddress"
		 WHERE channel."chainId" = ? AND channel."contractAddress" = ?
		   AND voucher.signature IS NOT NULL
		   AND voucher."cumulativeMicroUsd" > channel."claimedMicroUsd" + channel."writtenOffMicroUsd"
		 ORDER BY channel."lastClaimedAt" ASC NULLS FIRST, voucher.timestamp ASC, channel.id ASC`,
		[escrow.chainId, escrow.contractAddress]
	);
	return rows.map((row) => ({
		...row,
		timestamp: parseDatabaseTimestamp(row.timestamp),
		suspensionEndsAt:
			row.suspensionEndsAt === null
				? null
				: parseDatabaseTimestamp(row.suspensionEndsAt),
		cumulativeMicroUsd: BigInt(row.cumulativeMicroUsd),
		unclaimedMicroUsd: BigInt(row.unclaimedMicroUsd),
	}));
}
