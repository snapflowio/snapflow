/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { queryInteger } from '@snapflow/schemas/common/fields/query.field';
import { decimalString } from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { BILLING_MONTHLY_SPEND_QUERY } from '../constants/billing.constants';

export const billingMonthlySpendQuerySchema = z.strictObject({
	months: queryInteger()
		.min(BILLING_MONTHLY_SPEND_QUERY.minimumMonths)
		.max(BILLING_MONTHLY_SPEND_QUERY.maximumMonths)
		.default(BILLING_MONTHLY_SPEND_QUERY.defaultMonths)
		.meta({
			description: 'UTC calendar months to return, ending with the current one',
		}),
});

export type BillingMonthlySpendQueryDto = z.output<
	typeof billingMonthlySpendQuerySchema
>;

const billingMonthlyCostSchema = contract(
	'BillingMonthlyCost',
	z.object({
		month: z.string().meta({ example: '2026-09' }),
		totalMicroUsd: decimalString,
	})
);

export type BillingMonthlyCostDto = z.input<typeof billingMonthlyCostSchema>;

export const billingMonthlySpendSchema = contract(
	'BillingMonthlySpend',
	z.object({
		months: z.array(billingMonthlyCostSchema).meta({
			description:
				'Effective usage per UTC calendar month, oldest first, ending with the current month; months without usage are zero',
		}),
		observedAt: z.iso.datetime(),
	})
);

export type BillingMonthlySpendDto = z.input<typeof billingMonthlySpendSchema>;
