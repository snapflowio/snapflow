/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { PayoutsDomain } from '@snapflow/contracts/payouts';
import { decimalString } from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import { priceCardSchema } from '../../marketplace/dto/price-card.dto';
import { postingHeldReasonSchema } from '../enums/channels/posting-held-reason.enum';
import { machinePayoutStateSchema } from '../enums/payouts/machine-payout-state.enum';
import { evmAddress } from './fields/evm.field';
import { hostPayoutRegistrationSchema } from './payouts/host-payout-registration.dto';

const machinePayoutsDomainSchema = contract(
	'PayoutsDomain',
	z.object({
		chainId: z.int().meta({ description: 'EIP-155 chain id' }),
		verifyingContract: evmAddress.meta({
			description: 'The supplier payouts contract',
		}),
		name: z.string(),
		version: z.string(),
	})
);

export type MachinePayoutsDomainDto = z.input<
	typeof machinePayoutsDomainSchema
>;

export function toMachinePayoutsDomainDto(
	domain: PayoutsDomain
): MachinePayoutsDomainDto {
	return { ...domain };
}

const machinePayoutPinSchema = contract(
	'MachinePayoutPin',
	z.object({
		current: evmAddress.nullable().meta({
			description:
				"The payout address the payouts contract pays the host key's earnings to, as indexed; null before the first registration",
		}),
		pending: evmAddress.nullable().meta({
			description:
				'A scheduled payout address change, as indexed; null when none is pending',
		}),
		effectiveAt: nullableTimestamp.meta({
			description:
				'When the pending change takes effect on its own, unless the current payout address cancels it first',
		}),
	})
);

const machineSupplyRatesSchema = contract(
	'MachineSupplyRates',
	priceCardSchema.pick({
		vcpuHourMicroUsd: true,
		memoryGibHourMicroUsd: true,
		gpuHourMicroUsd: true,
		diskGibMonthMicroUsd: true,
	})
);

const machineSettlementOrderSchema = contract(
	'MachineSettlementOrder',
	z.object({
		workloadId: z.string(),
		placementPriceId: z.uuid().nullable(),
		supplyRates: machineSupplyRatesSchema.meta({
			description:
				'What the host earns for the workload, before the platform fee',
		}),
		fundedThrough: z.iso.datetime().meta({
			description:
				"Until when the payment channel that carries the order's charge covers its charges; the machine holds the workload once this lags by more than fundingIntervalSeconds x fundingGraceIntervals",
		}),
		endedAt: nullableTimestamp.meta({
			description: 'When the order ended; null while it runs',
		}),
	})
);

export type MachineSettlementOrderDto = z.input<
	typeof machineSettlementOrderSchema
>;

const machineEarningsSchema = contract(
	'MachineEarnings',
	z.object({
		accruedUnpostedMicroUsd: decimalString.meta({
			description:
				'Earnings of the host key that customers paid or signed a voucher for and that Snapflow owes a posting for, micro-USD; the machine compares this with its unposted limit. Earnings counted in heldMicroUsd are not in it',
		}),
		heldMicroUsd: decimalString.meta({
			description:
				"Earnings of the host key that customers paid or signed a voucher for and whose posting waits for the host, for the reason in heldReason, micro-USD; still owed to the host, never counted against the unposted limit, and never a reason to hold a customer's workload",
		}),
		unsignedMicroUsd: decimalString.meta({
			description:
				'Earnings of the host key for usage its customers have not signed a voucher for yet, micro-USD; not counted against the unposted limit, and written off when the customer never pays',
		}),
		heldReason: postingHeldReasonSchema.nullable().meta({
			description:
				'Why posting of the earnings in heldMicroUsd is held, the reason of the oldest held charge; null while nothing is held',
		}),
		lockedMicroUsd: decimalString.meta({
			description:
				'Posted earnings still inside the release delay, micro-USD, as indexed',
		}),
		availableMicroUsd: decimalString.meta({
			description: 'Posted earnings that can be withdrawn now, micro-USD',
		}),
		nextUnlockAt: nullableTimestamp.meta({
			description:
				'When the next locked earnings become available; null while none are locked',
		}),
		lastPostedAt: nullableTimestamp.meta({
			description: "When Snapflow last posted the host key's earnings",
		}),
		postedTotalMicroUsd: decimalString.meta({
			description: 'Everything ever posted to the host key, micro-USD',
		}),
		withdrawnTotalMicroUsd: decimalString.meta({
			description: 'Everything ever withdrawn by the host key, micro-USD',
		}),
	})
);

export type MachineEarningsDto = z.input<typeof machineEarningsSchema>;

const machineLatestWithdrawalSchema = contract(
	'MachineLatestWithdrawal',
	z.object({
		txHash: z.string(),
		amountMicroUsd: decimalString.meta({
			description: 'What the payout address received, micro-USD',
		}),
		at: z.iso.datetime(),
	})
);

export const machineSettlementDocumentSchema = contract(
	'MachineSettlementDocument',
	z.object({
		digest: z.string(),
		payoutsDomain: machinePayoutsDomainSchema,
		hostAddress: evmAddress.nullable().meta({
			description:
				"The machine's current host key, null before it enrolled one",
		}),
		draining: z.boolean(),
		payoutWalletAddress: evmAddress.nullable().meta({
			description:
				"The organization's sanctions-screened payout wallet: the only payout address the host key may register",
		}),
		payout: machinePayoutPinSchema,
		payoutState: machinePayoutStateSchema,
		payoutRegistration: hostPayoutRegistrationSchema.nullable().meta({
			description: "The host key's latest payout registration",
		}),
		payoutNonce: decimalString.nullable().meta({
			description:
				"The host key's nonce in the payouts contract, which its next PayoutAddress commits to; null while the chain is unreachable",
		}),
		fundingIntervalSeconds: z.int(),
		fundingGraceIntervals: z.int(),
		orders: z.array(machineSettlementOrderSchema),
		earnings: machineEarningsSchema.meta({
			description: "The host key's earnings; zero without a host key",
		}),
		payoutMinimumMicroUsd: decimalString.meta({
			description:
				"The organization's available earnings, summed over its host keys, are paid out automatically at least once a day at or above this, micro-USD",
		}),
		latestWithdrawal: machineLatestWithdrawalSchema.nullable().meta({
			description: "The host key's latest withdrawal",
		}),
	})
);

export type MachineSettlementDocumentDto = z.input<
	typeof machineSettlementDocumentSchema
>;
