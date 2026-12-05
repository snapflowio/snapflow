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
import { machinePayoutStateSchema } from '../enums/machine-payout-state.enum';
import { evmAddress } from './fields/evm.field';

const nullableMicroUsd = decimalString.nullable();

export const hostMachineEarningsSchema = contract(
	'HostMachineEarnings',
	z.object({
		machineId: z.uuid(),
		machineName: z.string(),
		hostAddress: evmAddress.meta({
			description:
				'The host key, the on-chain host of the payment channels it earned on',
		}),
		current: z.boolean().meta({
			description:
				'False once the machine enrolled a newer host key; a retired key keeps what it was credited until the machine settles it',
		}),
		payoutAddress: evmAddress.nullable().meta({
			description:
				"The payout address the escrow pays the key's earnings to, as indexed; null until the machine registers one",
		}),
		pendingPayoutAddress: evmAddress.nullable().meta({
			description:
				'A scheduled change of the payout address, as indexed; the current payout address can cancel it until it takes effect',
		}),
		payoutEffectiveAt: z.iso.datetime().nullable().meta({
			description: 'When the pending payout address change takes effect',
		}),
		payoutState: machinePayoutStateSchema.meta({
			description:
				"Where the key's on-chain payout stands against the organization's payout wallet",
		}),
		unclaimedMicroUsd: decimalString.meta({
			description:
				"What the key's signed vouchers still owe it beyond what was claimed, after the fee, in micro-USD",
		}),
		creditedMicroUsd: decimalString.meta({
			description:
				'Earnings claims credited and not withdrawn yet, in micro-USD',
		}),
		availableMicroUsd: nullableMicroUsd.meta({
			description:
				"The credited earnings past the escrow's withdrawal delay, which the next payout can withdraw, in micro-USD; null while the chain is unreachable",
		}),
		lockedMicroUsd: nullableMicroUsd.meta({
			description:
				"The credited earnings still inside the escrow's withdrawal delay, in micro-USD; null while the chain is unreachable",
		}),
		unlocksAt: z.iso.datetime().nullable().meta({
			description:
				'When the next locked earnings become available; null while none are locked or the chain is unreachable',
		}),
		withdrawnMicroUsd: decimalString.meta({
			description: 'Earnings withdrawn so far, in micro-USD',
		}),
		frozenMicroUsd: decimalString.meta({
			description: 'Value frozen while the key was blocked, in micro-USD',
		}),
		blockedAt: z.iso.datetime().nullable(),
		pendingMicroUsd: decimalString.meta({
			description:
				'Unclaimed plus credited: everything not paid out yet, in micro-USD',
		}),
		relayFeeMicroUsd: nullableMicroUsd.meta({
			description:
				"The relay fee the machine's next payout would pay at the chain's live gas price plus the relay fee margin, in micro-USD; null while the chain cannot be priced",
		}),
		netPayoutMicroUsd: nullableMicroUsd.meta({
			description:
				'What the next payout would bring the payout wallet: the available earnings minus the relay fee, never below zero, in micro-USD; null while the chain cannot be priced or read',
		}),
		payoutThresholdMicroUsd: nullableMicroUsd.meta({
			description:
				'Available earnings from which the machine is paid out: the payout minimum plus the relay fee, in micro-USD; null while the chain cannot be priced or read',
		}),
		payoutDue: z.boolean().meta({
			description:
				'True when the machine settles on its next check: the net payout reached the payout minimum, or the machine drains or a signer cap holds its vouchers and the payout still exceeds its fee',
		}),
		nextPayoutAt: z.iso.datetime().nullable().meta({
			description:
				"When the machine's next payout is expected: its next settlement check while the payout is due; null while it is not",
		}),
		claimDeadlineAt: z.iso.datetime().nullable().meta({
			description:
				"The earliest deadline among the key's unclaimed vouchers: a paying customer's withdrawal unlocking or a signing key expiring or ending its thaw. Snapflow claims them into the credited balance at its own gas before it, so they are never lost to a fee",
		}),
	})
);

export type HostMachineEarningsDto = z.input<typeof hostMachineEarningsSchema>;

export const hostEscrowBalanceSchema = contract(
	'HostEscrowBalance',
	z.object({
		payoutWalletAddress: evmAddress.nullable().meta({
			description:
				'The linked payout wallet, which host settlements pay earnings into',
		}),
		unclaimedMicroUsd: decimalString.meta({
			description:
				'Signed and not claimed yet across all machines, after the fee, in micro-USD',
		}),
		creditedMicroUsd: decimalString.meta({
			description:
				'Credited and not withdrawn yet across all machines, in micro-USD',
		}),
		availableMicroUsd: nullableMicroUsd.meta({
			description:
				"Credited earnings past the escrow's withdrawal delay across all machines, in micro-USD; null while the chain is unreachable",
		}),
		lockedMicroUsd: nullableMicroUsd.meta({
			description:
				"Credited earnings still inside the escrow's withdrawal delay across all machines, in micro-USD; null while the chain is unreachable",
		}),
		nextUnlockAt: z.iso.datetime().nullable().meta({
			description:
				'When the next locked earnings of any machine become available; null while none are locked or the chain is unreachable',
		}),
		withdrawnMicroUsd: decimalString.meta({
			description: 'Withdrawn so far across all machines, in micro-USD',
		}),
		frozenMicroUsd: decimalString.meta({
			description: 'Frozen across all machines, in micro-USD',
		}),
		pendingMicroUsd: decimalString.meta({
			description:
				'Unclaimed plus credited across all machines, not paid out yet, in micro-USD',
		}),
		payoutMinimumMicroUsd: decimalString.meta({
			description:
				'What a payout must bring after its relay fee, micro-USD, before a machine settles; smaller earnings carry over',
		}),
		relayFeeMicroUsd: nullableMicroUsd.meta({
			description:
				"The relay fee of a payout that withdraws credited earnings without claims, at the chain's live gas price plus the relay fee margin, in micro-USD; each claimed channel adds a little. Null while the chain cannot be priced",
		}),
		claimDeadlineNoticeSeconds: z.int().meta({
			description:
				'How long before a claim deadline Snapflow claims the unclaimed value into the credited balance at its own gas, in seconds',
		}),
		nextPayoutAt: z.iso.datetime().nullable().meta({
			description:
				'The soonest expected payout over all machines; null while no machine is due',
		}),
		machines: z.array(hostMachineEarningsSchema),
	})
);

export type HostEscrowBalanceDto = z.input<typeof hostEscrowBalanceSchema>;
