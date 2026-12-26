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
import { pendingAutoTopUpChangeKindSchema } from '../../enums/escrow/pending-auto-top-up-change-kind.enum';
import { pendingDepositKindSchema } from '../../enums/escrow/pending-deposit-kind.enum';
import { pendingDepositStageSchema } from '../../enums/escrow/pending-deposit-stage.enum';
import { pendingWithdrawalChangeKindSchema } from '../../enums/escrow/pending-withdrawal-change-kind.enum';
import { evmAddress } from '../fields/evm.field';

const pendingEscrowDepositSchema = contract(
	'PendingEscrowDeposit',
	z.object({
		kind: pendingDepositKindSchema.meta({
			description:
				'escrow: a deposit into the escrow for the team wallet; wallet: USDC arriving at the team wallet itself, such as from an exchange, which auto sweep then moves into the escrow',
		}),
		stage: pendingDepositStageSchema.meta({
			description:
				'confirming: on chain and not indexed yet; finalizing: indexed and held until the chain finalizes it',
		}),
		transactionHash: z.string(),
		logIndex: z.int(),
		payerAddress: evmAddress.meta({
			description: 'The address the USDC came from',
		}),
		amountMicroUsd: decimalString.meta({
			description: 'Amount credited, in micro-USD',
		}),
		blockNumber: z.int(),
		blockTimestamp: z.iso.datetime(),
		confirmations: z.int().meta({
			description: 'Blocks on top of the deposit, its own included',
		}),
		requiredConfirmations: z.int().meta({
			description: 'Confirmations the stage waits for',
		}),
	})
);

export type PendingEscrowDepositDto = z.input<
	typeof pendingEscrowDepositSchema
>;

const pendingWithdrawalChangeSchema = contract(
	'PendingWithdrawalChange',
	z.object({
		kind: pendingWithdrawalChangeKindSchema,
		transactionHash: z.string(),
		amountMicroUsd: decimalString.meta({
			description: 'Amount the change moves, in micro-USD',
		}),
		blockNumber: z.int(),
		blockTimestamp: z.iso.datetime(),
	})
);

export type PendingWithdrawalChangeDto = z.input<
	typeof pendingWithdrawalChangeSchema
>;

const pendingAutoTopUpChangeSchema = contract(
	'PendingAutoTopUpChange',
	z.object({
		kind: pendingAutoTopUpChangeKindSchema,
		payerAddress: evmAddress.meta({
			description: 'The payer whose limits for the team wallet changed',
		}),
		transactionHash: z.string(),
		blockNumber: z.int(),
		blockTimestamp: z.iso.datetime(),
	})
);

export type PendingAutoTopUpChangeDto = z.input<
	typeof pendingAutoTopUpChangeSchema
>;

export const escrowPendingChangesSchema = contract(
	'EscrowPendingChanges',
	z.object({
		latestBlock: z.int(),
		safeBlock: z.int(),
		indexedThroughBlock: nullableInteger.meta({
			description: 'Last chain block whose escrow events are indexed',
		}),
		observedAt: z.iso.datetime(),
		deposits: z.array(pendingEscrowDepositSchema).meta({
			description:
				'Deposits for the team wallet not in its balance yet, newest first',
		}),
		withdrawalChanges: z.array(pendingWithdrawalChangeSchema).meta({
			description:
				'Withdrawal requests, cancellations and completions of the team wallet on chain and not indexed yet, newest first',
		}),
		autoTopUpChanges: z.array(pendingAutoTopUpChangeSchema).meta({
			description:
				'Auto top-up limits a payer set or removed for the team wallet on the active deposit router, on chain and not indexed yet, newest first',
		}),
	})
);

export type EscrowPendingChangesDto = z.input<
	typeof escrowPendingChangesSchema
>;
