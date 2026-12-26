/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */
import type { EntityManager } from '@mikro-orm/postgresql';
import type { Hex } from 'viem';
import { MACHINE_USAGE_GENESIS_DIGEST } from '../../../machine/constants/machine-usage.constants';
import { receiptDigestWord } from '../../utils/vouchers/receipt-chain.util';

export async function receiptChainHeads(
	manager: EntityManager,
	placementIds: readonly string[]
): Promise<Hex[]> {
	if (placementIds.length === 0) return [];
	const rows = await manager.execute<{ digest: string | null }[]>(
		`SELECT head."payloadDigest" AS digest
		 FROM unnest(ARRAY[?]::uuid[]) WITH ORDINALITY AS placement(id, position)
		 LEFT JOIN LATERAL (
			SELECT receipt."payloadDigest"
			FROM machine_usage_receipt receipt
			WHERE receipt."placementId" = placement.id
			ORDER BY receipt."sampledAt" DESC, receipt."receivedAt" DESC
			LIMIT 1
		 ) head ON true
		 ORDER BY placement.position`,
		[[...placementIds]]
	);
	return rows.map(({ digest }) =>
		receiptDigestWord(digest ?? MACHINE_USAGE_GENESIS_DIGEST)
	);
}
