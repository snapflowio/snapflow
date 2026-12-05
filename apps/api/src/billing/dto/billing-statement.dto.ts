/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { STATEMENT_MONTH_EXAMPLE } from '../constants/billing-statement.constants';

const statementMonth = z.string().meta({
	description: 'Statement month as YYYY-MM',
	example: STATEMENT_MONTH_EXAMPLE,
});

export const statementPeriodShape = {
	month: statementMonth,
	periodStart: z.iso.datetime(),
	periodEnd: z.iso.datetime(),
};

export const sandboxUsageAmountFields = z.object({
	sandboxId: z.string(),
	sandboxName: z
		.string()
		.optional()
		.meta({ description: 'Omitted once the sandbox is deleted' }),
	amountMicroUsd: z.string(),
});

export const billingStatementSummarySchema = contract(
	'BillingStatementSummary',
	z.object({
		...statementPeriodShape,
		open: z
			.boolean()
			.meta({ description: 'Whether the month is still in progress' }),
	})
);

export type BillingStatementSummaryDto = z.input<
	typeof billingStatementSummarySchema
>;

const billingStatementCustomerSchema = contract(
	'BillingStatementCustomer',
	z.object({
		openingCreditMicroUsd: z.string(),
		closingCreditMicroUsd: z.string(),
		depositsMicroUsd: z
			.string()
			.meta({ description: 'USDC deposited into the escrow' }),
		withdrawalsMicroUsd: z
			.string()
			.meta({ description: 'USDC withdrawn from the escrow' }),
		claimsPaidMicroUsd: z.string().meta({
			description:
				'USDC that claims paid from the escrow to hosts and Snapflow; settles usage already charged, so it does not change the credit',
		}),
		usageMicroUsd: z.string().meta({
			description:
				'Usage charged in the month, all in: host compute plus Snapflow fee',
		}),
		hostComputeMicroUsd: z.string().meta({
			description: "The hosts' share of the usage: what their machines charged",
		}),
		snapflowFeeMicroUsd: z.string().meta({
			description: "Snapflow's fee on the usage, its markup on host prices",
		}),
		usageBySandbox: z.array(
			contract('BillingStatementSandboxUsage', sandboxUsageAmountFields)
		),
		storageMicroUsd: z.string().meta({
			description:
				'Snapflow storage: archives, snapshots, templates and volume backups kept in the month',
		}),
	})
);

export type BillingStatementCustomerDto = z.input<
	typeof billingStatementCustomerSchema
>;

const billingStatementHostSchema = contract(
	'BillingStatementHost',
	z.object({
		earningsMicroUsd: z
			.string()
			.meta({ description: 'Host earnings recorded in the month' }),
		claimedMicroUsd: z
			.string()
			.meta({ description: 'Earnings that claims paid to the payout wallet' }),
	})
);

export type BillingStatementHostDto = z.input<
	typeof billingStatementHostSchema
>;

export const billingStatementSchema = contract(
	'BillingStatement',
	billingStatementSummarySchema.extend({
		customer: billingStatementCustomerSchema,
		host: billingStatementHostSchema,
	})
);

export type BillingStatementDto = z.input<typeof billingStatementSchema>;
