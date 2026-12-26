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
import { hostWithdrawalStateSchema } from '../../enums/payouts/host-withdrawal-state.enum';

export const hostWithdrawalStatusSchema = contract(
	'HostWithdrawalStatus',
	z.object({
		state: hostWithdrawalStateSchema.meta({
			description:
				'Whether a withdrawal can be asked for now, one is on its way, or what stops it',
		}),
		amountMicroUsd: decimalString.meta({
			description:
				'What a withdrawal asked for now pays out: the available earnings of every host key that holds at least the minimum and pays the payout wallet, micro-USD',
		}),
		minimumMicroUsd: decimalString.meta({
			description:
				'The least available earnings a host key must hold to be paid out on request, micro-USD',
		}),
		lastAttemptFailed: z.boolean().meta({
			description:
				'True when the latest payout of some of these earnings did not go through; they are still available',
		}),
	})
);

export type HostWithdrawalStatusDto = z.input<
	typeof hostWithdrawalStatusSchema
>;
