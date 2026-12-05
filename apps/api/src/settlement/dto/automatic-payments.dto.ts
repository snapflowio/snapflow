/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { decimalString } from '@snapflow/schemas/common/fields/string.field';
import * as z from 'zod';
import { toIsoStringOrNull } from '../../common/utils/time.util';
import { SettlementErrorCode } from '../constants/payment-channel.constants';
import { admissionVoucherLimitSchema } from '../enums/voucher-limit.enum';
import type { AutomaticPaymentsGap } from '../types/automatic-payments.types';

const automaticPaymentsGapSchema = z.object({
	reason: admissionVoucherLimitSchema,
	hourlyCapMicroUsd: decimalString.nullable(),
	spendCapMicroUsd: decimalString.nullable(),
	hourlySpendMicroUsd: decimalString,
	expiresAt: z.iso.datetime().nullable(),
});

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
		expiresAt: toIsoStringOrNull(gap.expiresAt),
	};
}

const automaticPaymentsRequiredErrorSchema = automaticPaymentsGapSchema.extend({
	code: z.literal(SettlementErrorCode.AUTOMATIC_PAYMENTS_REQUIRED),
	message: z.string(),
});

export type AutomaticPaymentsRequiredErrorDto = z.input<
	typeof automaticPaymentsRequiredErrorSchema
>;
