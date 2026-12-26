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
import {
	ReceiptDocumentFormat,
	ReceiptPaymentKind,
} from '../constants/billing-receipt.constants';
import {
	STATEMENT_MONTH_EXAMPLE,
	STATEMENT_MONTH_PATTERN,
} from '../constants/billing-statement.constants';
import { billingReceiptBillToSchema } from './billing-profile.dto';
import { statementPeriodShape, usageByResource } from './billing-statement.dto';

export const issueBillingReceiptSchema = contract(
	'IssueBillingReceipt',
	z.strictObject({
		month: z.string().regex(STATEMENT_MONTH_PATTERN).meta({
			description:
				'Closed statement month to issue the receipt for, as YYYY-MM',
			example: STATEMENT_MONTH_EXAMPLE,
		}),
	})
);

export type IssueBillingReceiptDto = z.output<typeof issueBillingReceiptSchema>;

export const billingReceiptDocumentParamsSchema = z.strictObject({
	receiptId: z.uuid(),
	format: z.enum(ReceiptDocumentFormat),
});

export type BillingReceiptDocumentParamsDto = z.output<
	typeof billingReceiptDocumentParamsSchema
>;

const billingReceiptConsumptionTaxSchema = contract(
	'BillingReceiptConsumptionTax',
	z.object({
		country: z.string().meta({
			description: 'ISO 3166-1 alpha-2 country the VAT is owed to',
		}),
		rateBasisPoints: z.int().nonnegative().meta({
			description: 'VAT rate in basis points (2000 is 20%)',
		}),
		taxMicroUsd: z.string().meta({
			description:
				'VAT charged in the month, less the VAT given back with refunds; negative when refunds of earlier months outweigh it',
		}),
	})
);

const billingReceiptPaymentSchema = contract(
	'BillingReceiptPayment',
	z.object({
		kind: z.enum(ReceiptPaymentKind),
		occurredAt: z.iso.datetime(),
		amountMicroUsd: z
			.string()
			.meta({ description: 'USDC moved, always positive' }),
		transactionHash: z.string().nullable().meta({
			description: 'Settlement chain transaction that moved the USDC',
		}),
	})
);

export const billingReceiptSummarySchema = contract(
	'BillingReceiptSummary',
	z.object({
		id: z.uuid(),
		number: z.string().meta({
			description: 'Receipt number, unique and sequential across Snapflow',
			example: 'SF-2026-000123',
		}),
		...statementPeriodShape,
		issuedAt: z.iso.datetime(),
		totalMicroUsd: z.string().meta({
			description:
				'Everything charged in the month including VAT, less refunds',
		}),
	})
);

export type BillingReceiptSummaryDto = z.input<
	typeof billingReceiptSummarySchema
>;

export const billingReceiptSchema = contract(
	'BillingReceipt',
	billingReceiptSummarySchema.extend({
		billTo: billingReceiptBillToSchema.meta({
			description: 'Billing details as they were when the receipt was issued',
		}),
		computeMicroUsd: z
			.string()
			.meta({ description: 'Running services and sandboxes' }),
		disksMicroUsd: z.string().meta({
			description: 'Volumes, and the disks of stopped services and sandboxes',
		}),
		storageMicroUsd: z.string().meta({
			description: 'Snapflow storage: archives, snapshots and backups',
		}),
		refundsMicroUsd: z.string().meta({
			description:
				'Refunds paid out in the month, before VAT; their VAT is taken off the VAT rows',
		}),
		netMicroUsd: z.string().meta({
			description: 'Charges less refunds, before VAT',
		}),
		consumptionTaxes: z.array(billingReceiptConsumptionTaxSchema).meta({
			description:
				'VAT on usage and Snapflow storage of the month per country and rate, less VAT given back with refunds; empty when no VAT applies or it is reverse charged',
		}),
		openingEscrowMicroUsd: z.string(),
		depositsMicroUsd: z.string(),
		withdrawalsMicroUsd: z.string(),
		paidMicroUsd: z
			.string()
			.meta({ description: 'USDC Snapflow collected from the escrow' }),
		closingEscrowMicroUsd: z.string(),
		usageByResource,
		payments: z.array(billingReceiptPaymentSchema),
		networkName: z.string().meta({
			description: 'Network the USDC escrow settles on',
			example: 'Base',
		}),
		explorerUrl: z.string().nullable().meta({
			description: "Block explorer of that network, for the payments' hashes",
		}),
	})
);

export type BillingReceiptDto = z.input<typeof billingReceiptSchema>;
