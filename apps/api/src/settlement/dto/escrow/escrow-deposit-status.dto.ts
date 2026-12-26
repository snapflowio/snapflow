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
import { nullableInteger } from '../../../common/dto/fields/number.field';
import { escrowDepositStatusSchema } from '../../enums/escrow/escrow-deposit-status.enum';
import { bytes32Hex } from '../fields/evm.field';

export const escrowDepositParamsSchema = z.strictObject({
	transactionHash: bytes32Hex.meta({
		description: 'Hash of the transaction that deposited for the team wallet',
	}),
});

export type EscrowDepositParamsDto = z.output<typeof escrowDepositParamsSchema>;

export const escrowDepositStatusResponseSchema = contract(
	'EscrowDepositStatusResponse',
	z.object({
		transactionHash: z.string(),
		status: escrowDepositStatusSchema.meta({
			description:
				"confirming: the transaction deposited for the team wallet and the indexer has not recorded it yet; finalizing: indexed and held until the chain confirms it long enough to credit; credited: in the organization's balance; not_found: the transaction is not mined yet, reverted, or deposited nothing for the team wallet",
		}),
		amountMicroUsd: decimalString.nullable().meta({
			description:
				'Sum of the Deposited amounts for the team wallet in the transaction, micro-USD',
		}),
		blockNumber: nullableInteger,
	})
);

export type EscrowDepositStatusDto = z.input<
	typeof escrowDepositStatusResponseSchema
>;
