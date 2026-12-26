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
import { billingResourceUsageSchema } from './billing-resource.dto';

const statementMonth = z.string().meta({
	description: 'Statement month as YYYY-MM',
	example: STATEMENT_MONTH_EXAMPLE,
});

export const statementPeriodShape = {
	month: statementMonth,
	periodStart: z.iso.datetime(),
	periodEnd: z.iso.datetime(),
};

export const usageByResource = z.array(billingResourceUsageSchema).meta({
	description:
		'Usage per service, sandbox and volume, highest first; builds, previews and volumes of a service count towards it',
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
		openingEscrowMicroUsd: z
			.string()
			.meta({ description: 'USDC held in the escrow when the month began' }),
		closingEscrowMicroUsd: z
			.string()
			.meta({ description: 'USDC held in the escrow when the month ended' }),
		depositsMicroUsd: z
			.string()
			.meta({ description: 'USDC deposited into the escrow' }),
		withdrawalsMicroUsd: z
			.string()
			.meta({ description: 'USDC withdrawn from the escrow' }),
		paidMicroUsd: z.string().meta({
			description:
				'USDC Snapflow collected from the escrow for charges, VAT included',
		}),
		openingOwedMicroUsd: z.string().meta({
			description:
				'Charges with their VAT not yet paid when the month began; negative when credit is left',
		}),
		closingOwedMicroUsd: z.string().meta({
			description:
				'Charges with their VAT not yet paid when the month ended; negative when credit is left',
		}),
		usageMicroUsd: z.string().meta({
			description:
				'Services, sandboxes and volumes charged in the month before VAT: compute plus disks',
		}),
		computeMicroUsd: z.string().meta({
			description: 'Running services and sandboxes',
		}),
		disksMicroUsd: z.string().meta({
			description: 'Volumes, and the disks of stopped services and sandboxes',
		}),
		usageByResource,
		storageMicroUsd: z.string().meta({
			description:
				'Snapflow storage before VAT: archives, snapshots and backups kept in the month',
		}),
		taxMicroUsd: z.string().meta({
			description:
				'VAT charged on the usage and storage of the month; 0 when no VAT applies or it is reverse charged',
		}),
		refundsMicroUsd: z.string().meta({
			description: 'Refunds Snapflow paid out in the month, VAT included',
		}),
	})
);

export type BillingStatementCustomerDto = z.input<
	typeof billingStatementCustomerSchema
>;

const billingStatementHostSchema = contract(
	'BillingStatementHost',
	z.object({
		postedMicroUsd: z.string().meta({
			description:
				"Earnings posted to the machines' payout addresses in the month",
		}),
		reducedMicroUsd: z.string().meta({
			description:
				'Posted earnings taken back in the month, such as for customer refunds',
		}),
		withdrawnMicroUsd: z.string().meta({
			description: 'Earnings withdrawn to payout wallets in the month',
		}),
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
