/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { evmAddress } from '../fields/evm.field';

export const SAFE_TRANSACTION_BUILDER_VERSION = '1.0';

const safeBuilderTransactionSchema = z.object({
	to: evmAddress,
	value: z.string().regex(/^\d+$/),
	data: z.string().regex(/^0x[0-9a-fA-F]*$/),
});

export const safeTransactionBatchSchema = contract(
	'SafeTransactionBatch',
	z.object({
		version: z.literal(SAFE_TRANSACTION_BUILDER_VERSION),
		chainId: z.string().regex(/^\d+$/),
		createdAt: z.number().int().nonnegative(),
		meta: z.object({
			name: z.string(),
			description: z.string(),
			createdFromSafeAddress: evmAddress,
		}),
		transactions: z.array(safeBuilderTransactionSchema).min(1),
	})
);

export type SafeTransactionBatch = z.output<typeof safeTransactionBatchSchema>;
