/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { maxBigInt } from '../../../common/utils/fixed-point.util';
import type { BlockedPropertyBatch } from '../../entities/sanctions/blocked-property-batch.entity';
import type { SanctionsCase } from '../../entities/sanctions/sanctions-case.entity';
import { BlockedPropertyBatchKind } from '../../enums/sanctions/blocked-property-batch-kind.enum';

export interface BlockedAmounts {
	readonly earnings: bigint;
	readonly unposted: bigint;
}

export interface BlockedPropertyStanding {
	readonly transferred: BlockedAmounts;
	readonly open: boolean;
	readonly releasedAt: Date | null;
}

export const NOTHING_BLOCKED: BlockedAmounts = { earnings: 0n, unposted: 0n };

export function batchAmounts(
	batch: Pick<BlockedPropertyBatch, 'earningsMicroUsd' | 'unpostedMicroUsd'>
): BlockedAmounts {
	return {
		earnings: BigInt(batch.earningsMicroUsd),
		unposted: BigInt(batch.unpostedMicroUsd),
	};
}

export function blockedTotal({ earnings, unposted }: BlockedAmounts): bigint {
	return earnings + unposted;
}

export function caseBlockedAmounts(
	found: Pick<
		SanctionsCase,
		'blockedPropertyMicroUsd' | 'blockedUnpostedMicroUsd'
	>
): BlockedAmounts {
	const unposted = BigInt(found.blockedUnpostedMicroUsd);
	return {
		earnings: BigInt(found.blockedPropertyMicroUsd) - unposted,
		unposted,
	};
}

export function pendingTransfer(
	blocked: BlockedAmounts,
	transferred: BlockedAmounts
): BlockedAmounts {
	return {
		earnings: maxBigInt(0n, blocked.earnings - transferred.earnings),
		unposted: maxBigInt(0n, blocked.unposted - transferred.unposted),
	};
}

export function blockedPropertyStanding(
	batches: readonly BlockedPropertyBatch[]
): BlockedPropertyStanding {
	let transferred = NOTHING_BLOCKED;
	let releasedAt: Date | null = null;
	let open = false;
	for (const batch of batches) {
		if (batch.executedAt === null) {
			open = true;
		} else if (batch.kind === BlockedPropertyBatchKind.RELEASE) {
			releasedAt = batch.executedAt;
		} else {
			const moved = batchAmounts(batch);
			transferred = {
				earnings: transferred.earnings + moved.earnings,
				unposted: transferred.unposted + moved.unposted,
			};
		}
	}
	return { transferred, open, releasedAt };
}

export function standingsByCase(
	batches: readonly BlockedPropertyBatch[]
): Map<string, BlockedPropertyStanding> {
	return new Map(
		[...Map.groupBy(batches, ({ caseId }) => caseId)].map(
			([caseId, ofCase]) => [caseId, blockedPropertyStanding(ofCase)]
		)
	);
}

export const NO_BLOCKED_PROPERTY_BATCHES = blockedPropertyStanding([]);

export interface BlockedPropertyCustody {
	readonly atLeast: bigint;
	readonly atMost: bigint;
}

export function blockedPropertyCustody(
	batches: readonly Pick<
		BlockedPropertyBatch,
		'kind' | 'executedAt' | 'earningsMicroUsd' | 'unpostedMicroUsd'
	>[]
): BlockedPropertyCustody {
	let atLeast = 0n;
	let atMost = 0n;
	for (const batch of batches) {
		const moved = blockedTotal(batchAmounts(batch));
		const executed = batch.executedAt !== null;
		if (batch.kind === BlockedPropertyBatchKind.RELEASE) {
			atLeast -= moved;
			if (executed) atMost -= moved;
		} else {
			atMost += moved;
			if (executed) atLeast += moved;
		}
	}
	return { atLeast: maxBigInt(0n, atLeast), atMost: maxBigInt(0n, atMost) };
}
