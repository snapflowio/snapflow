/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MAX_BATCH_SIZE } from '@snapflow/contracts/escrow';
import {
	decimalString,
	hexString,
} from '@snapflow/schemas/common/fields/string.field';
import { uniqueItemsBy } from '@snapflow/schemas/common/refinements/unique-items.refinement';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../common/utils/time.util';
import { MACHINE_HOST_SIGNATURE_PATTERN } from '../../machine/constants/machine-registration.constants';
import type { HostSettlement } from '../entities/host-settlement.entity';
import { hostSettlementStatusSchema } from '../enums/host-settlement-status.enum';
import { bytes32Hex, evmAddress } from './fields/evm.field';

const hostSettlementItemSchema = contract(
	'HostSettlementItem',
	z.object({
		paymentChannelId: z.uuid(),
		voucherId: z.uuid(),
		maxAmountMicroUsd: decimalString.meta({
			description: 'The most the claim may pay, micro-USD',
		}),
	})
);

export const hostSettlementSchema = contract(
	'HostSettlement',
	z.object({
		id: z.uuid(),
		hostAddress: evmAddress,
		payoutAddress: evmAddress.meta({
			description:
				"The host key's pinned payout address the escrow pays, which equaled the organization's payout wallet when the settlement was accepted",
		}),
		relayFeeMicroUsd: decimalString.meta({
			description:
				'The relay fee the host signed, micro-USD; 0 for a settlement that only claims',
		}),
		nonce: decimalString,
		deadline: z.iso.datetime(),
		items: z.array(hostSettlementItemSchema),
		status: hostSettlementStatusSchema,
		transactionHash: z.string().nullable(),
		error: z.string().nullable(),
		createdAt: z.iso.datetime(),
		settledAt: nullableTimestamp,
	})
);

export type HostSettlementDto = z.input<typeof hostSettlementSchema>;

export function toHostSettlementDto(
	settlement: HostSettlement
): HostSettlementDto {
	return {
		id: settlement.id,
		hostAddress: settlement.hostAddress,
		payoutAddress: settlement.payoutAddress,
		relayFeeMicroUsd: settlement.relayFeeMicroUsd,
		nonce: settlement.nonce,
		deadline: settlement.deadline.toISOString(),
		items: settlement.items,
		status: settlement.status,
		transactionHash: settlement.transactionHash,
		error: settlement.error,
		createdAt: settlement.createdAt.toISOString(),
		settledAt: toIsoStringOrNull(settlement.settledAt),
	};
}

export const settleMachineChannelsSchema = contract(
	'SettleMachineChannels',
	z.strictObject({
		channelIds: z
			.array(bytes32Hex)
			.max(MAX_BATCH_SIZE)
			.check(uniqueItemsBy((channelId: string) => channelId.toLowerCase()))
			.meta({
				description:
					'Escrow channel ids whose latest signed voucher to claim; empty to withdraw what is already credited',
			}),
		relayFee: decimalString.meta({
			description:
				"Relay fee in USDC base units, at least the quote for this many channels and paid from the earnings past the withdrawal delay; 0 only claims the channels into the locked earnings at Snapflow's gas, without a withdrawal",
		}),
		nonce: decimalString.meta({
			description: "The host key's hostWithdrawalNonceOf from the document",
		}),
		deadline: decimalString.meta({
			description: 'Signature deadline in Unix seconds',
		}),
		signature: hexString(MACHINE_HOST_SIGNATURE_PATTERN).meta({
			description: "The host key's 65-byte EIP-712 HostWithdrawal signature",
		}),
	})
);

export type SettleMachineChannelsDto = z.output<
	typeof settleMachineChannelsSchema
>;
