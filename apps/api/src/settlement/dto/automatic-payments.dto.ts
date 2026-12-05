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
import { SettlementErrorCode } from '../constants/payment-channel.constants';
import { voucherLimitSchema } from '../enums/voucher-limit.enum';
import type { AutomaticPaymentsGap } from '../types/automatic-payments.types';

const automaticPaymentsGapFields = z.object({
	reason: voucherLimitSchema.meta({
		description:
			'Why Snapflow cannot sign vouchers for the organization: the delegated signer is missing, revoked, stopping, expired, out of scope, its hourly limit is below the running sandboxes, or its total limit is nearly spent',
	}),
	hourlyCapMicroUsd: decimalString.nullable().meta({
		description:
			'The hourly spending limit of the delegated signer, micro-USD; set when it is too low',
	}),
	spendCapMicroUsd: decimalString.nullable().meta({
		description:
			'The total spending limit of the delegated signer, micro-USD; null without a signer',
	}),
	hourlySpendMicroUsd: decimalString.meta({
		description: 'What the running sandboxes cost per hour now, micro-USD',
	}),
	expiresAt: z.iso.datetime().nullable().meta({
		description: 'When the delegated signer expired; set when it expired',
	}),
});

export const automaticPaymentsGapSchema = contract(
	'AutomaticPaymentsGap',
	automaticPaymentsGapFields
);

export type AutomaticPaymentsGapDto = z.input<
	typeof automaticPaymentsGapSchema
>;

export function toAutomaticPaymentsGapDto(
	gap: AutomaticPaymentsGap
): AutomaticPaymentsGapDto {
	return {
		reason: gap.limit,
		hourlyCapMicroUsd: gap.hourlyCapMicroUsd?.toString() ?? null,
		spendCapMicroUsd: gap.spendCapMicroUsd?.toString() ?? null,
		hourlySpendMicroUsd: gap.hourlySpendMicroUsd.toString(),
		expiresAt: gap.expiresAt?.toISOString() ?? null,
	};
}

export const automaticPaymentsRequiredErrorSchema = contract(
	'AutomaticPaymentsRequiredError',
	automaticPaymentsGapFields.extend({
		code: z
			.literal(SettlementErrorCode.AUTOMATIC_PAYMENTS_REQUIRED)
			.meta({ example: SettlementErrorCode.AUTOMATIC_PAYMENTS_REQUIRED }),
		message: z.string(),
	})
);

export type AutomaticPaymentsRequiredErrorDto = z.input<
	typeof automaticPaymentsRequiredErrorSchema
>;
