/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { EscrowSigner } from '../../entities/delegated-signer/escrow-signer.entity';

type SignerGrant = Pick<
	EscrowSigner,
	'chainId' | 'contractAddress' | 'customerAddress' | 'signerAddress'
>;

export async function signerOutstanding(
	manager: EntityManager,
	{ chainId, contractAddress, customerAddress, signerAddress }: SignerGrant,
	exceptPaymentChannelId: string | null
): Promise<bigint> {
	const [row] = await manager.execute<{ outstanding: string }[]>(
		`SELECT COALESCE(SUM(GREATEST(voucher."cumulativeMicroUsd" - channel."claimedMicroUsd" - channel."writtenOffMicroUsd", 0)), 0)::text AS outstanding
		 FROM payment_channel channel
		 JOIN payment_voucher voucher ON voucher.id = channel."latestVoucherId"
		 WHERE channel."chainId" = ? AND channel."contractAddress" = ?
			AND channel."customerAddress" = ?
			AND voucher."signerAddress" = ?
			AND channel.id IS DISTINCT FROM ?::uuid`,
		[
			chainId,
			contractAddress,
			customerAddress,
			signerAddress,
			exceptPaymentChannelId,
		]
	);
	return row ? BigInt(row.outstanding) : 0n;
}
