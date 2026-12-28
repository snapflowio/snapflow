/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { decimalString } from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { nullableTimestamp } from '../../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../../common/utils/time.util';
import type { BlockedPropertyBatch } from '../../entities/sanctions/blocked-property-batch.entity';
import { blockedPropertyBatchKindSchema } from '../../enums/sanctions/blocked-property-batch-kind.enum';
import { bytes32Hex, evmAddress } from '../fields/evm.field';
import {
	type SafeTransactionBatch,
	safeTransactionBatchSchema,
} from '../safe/safe-transaction-batch.dto';

export const blockedPropertyBatchSchema = contract(
	'BlockedPropertyBatch',
	z.object({
		id: z.uuid(),
		caseId: z.uuid(),
		kind: blockedPropertyBatchKindSchema,
		earningsMicroUsd: decimalString.meta({
			description:
				'Earnings taken back from the host lock that this batch moves, micro-USD',
		}),
		unpostedMicroUsd: decimalString.meta({
			description:
				'Collected earnings not posted that this batch moves, micro-USD',
		}),
		safeAddress: evmAddress.meta({
			description: 'The Safe that executes the batch',
		}),
		recipientAddress: evmAddress.nullable().meta({
			description:
				'Where the batch sends the earnings part: the Blocked Property Safe for a transfer, the host payout wallet for a release',
		}),
		builtAt: z.iso.datetime(),
		builtByUserId: z.uuid().nullable(),
		executedAt: nullableTimestamp.meta({
			description: 'When staff recorded the executed transaction',
		}),
		executedTxHash: bytes32Hex.nullable(),
		safeBatch: safeTransactionBatchSchema.meta({
			description:
				'The Safe Transaction Builder file; the same file every time until the batch is discarded',
		}),
	})
);

export type BlockedPropertyBatchDto = z.input<
	typeof blockedPropertyBatchSchema
>;

export function toBlockedPropertyBatchDto(
	batch: BlockedPropertyBatch,
	safeBatch: SafeTransactionBatch
): BlockedPropertyBatchDto {
	return {
		id: batch.id,
		caseId: batch.caseId,
		kind: batch.kind,
		earningsMicroUsd: batch.earningsMicroUsd,
		unpostedMicroUsd: batch.unpostedMicroUsd,
		safeAddress: batch.safeAddress,
		recipientAddress: batch.recipientAddress,
		builtAt: batch.builtAt.toISOString(),
		builtByUserId: batch.builtByUserId,
		executedAt: toIsoStringOrNull(batch.executedAt),
		executedTxHash: batch.executedTxHash,
		safeBatch,
	};
}

export const recordBlockedPropertyBatchSchema = contract(
	'RecordBlockedPropertyBatch',
	z.strictObject({
		transactionHash: bytes32Hex.meta({
			description: 'The transaction in which the Safe executed the batch',
		}),
	})
);

export type RecordBlockedPropertyBatchDto = z.output<
	typeof recordBlockedPropertyBatchSchema
>;
