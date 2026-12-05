/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { dateTimeCodec } from '@snapflow/schemas/common/fields/date-time.field';
import { pageLimit } from '@snapflow/schemas/common/fields/query.field';
import { decimalString } from '@snapflow/schemas/common/fields/string.field';
import { cursorPageQueryShape } from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { cursorPage } from '../../common/dto/cursor-page.dto';
import { HOST_PAYOUT_QUERY } from '../constants/escrow.constants';
import { evmAddress } from './fields/evm.field';

const hostPayoutClaimSchema = contract(
	'HostPayoutClaim',
	z.object({
		channelId: z.string().meta({ description: 'The payment channel claimed' }),
		amountMicroUsd: decimalString.meta({
			description:
				"The machine's share of the claim after the fee, in micro-USD",
		}),
		claimedAt: z.iso.datetime(),
		transactionHash: z.string(),
	})
);

export type HostPayoutClaimDto = z.input<typeof hostPayoutClaimSchema>;

const hostPayoutSchema = contract(
	'HostPayout',
	z.object({
		id: z.uuid(),
		machineId: z.uuid().nullable().meta({
			description:
				'The machine whose host key was paid out; null once the key is gone',
		}),
		machineName: z.string().nullable(),
		hostAddress: evmAddress.meta({ description: 'The host key paid out' }),
		payoutAddress: evmAddress.meta({
			description: 'The wallet the payout went to',
		}),
		grossMicroUsd: decimalString.meta({
			description: 'Net plus the network fee, in micro-USD',
		}),
		feeMicroUsd: decimalString.meta({
			description: 'Network fee the payout paid its relayer, in micro-USD',
		}),
		netMicroUsd: decimalString.meta({
			description: 'What reached the payout wallet, in micro-USD',
		}),
		transactionHash: z.string(),
		blockNumber: z.int(),
		paidAt: z.iso.datetime(),
		claims: z.array(hostPayoutClaimSchema).meta({
			description:
				'Claims credited to the host key since its previous payout, oldest first',
		}),
	})
);

export type HostPayoutDto = z.input<typeof hostPayoutSchema>;

export const hostPayoutPageSchema = cursorPage(
	'HostPayoutPage',
	hostPayoutSchema
);

export type HostPayoutPageDto = z.input<typeof hostPayoutPageSchema>;

export const listHostPayoutsQuerySchema = z.strictObject({
	...cursorPageQueryShape,
	limit: pageLimit(HOST_PAYOUT_QUERY),
	machineId: z.uuid().optional().meta({
		description: "Only payouts of this machine's host keys",
	}),
	from: dateTimeCodec
		.optional()
		.meta({ description: 'Only payouts at or after this time' }),
	to: dateTimeCodec
		.optional()
		.meta({ description: 'Only payouts at or before this time' }),
});

export type ListHostPayoutsQueryDto = z.output<
	typeof listHostPayoutsQuerySchema
>;
