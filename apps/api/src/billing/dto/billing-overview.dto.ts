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
import { automaticPaymentsGapSchema } from '../../settlement/dto/automatic-payments.dto';
import {
	AccountFundingState,
	BillingAdmissionBlocker,
	BillingForecastConfidence,
} from '../constants/billing.constants';

const billingMoneyBreakdownSchema = contract(
	'BillingMoneyBreakdownDto',
	z.object({
		actualMicroUsd: z.string(),
		forecastMicroUsd: z.string(),
		forecastConfidence: z.enum(BillingForecastConfidence),
		forecastObservationDays: z.int(),
		limitMicroUsd: z.string().optional(),
		utilizationBasisPoints: z.int().optional(),
		warningThresholdBasisPoints: z.int().optional().meta({
			description:
				'Share of the limit at which spend is flagged, when a limit is set.',
		}),
	})
);

export type BillingMoneyBreakdownDto = z.input<
	typeof billingMoneyBreakdownSchema
>;

const billingFundingSchema = contract(
	'BillingFundingDto',
	z.object({
		freeMicroUsd: z
			.string()
			.meta({ description: 'Free escrow balance of the funding wallet' }),
		pendingWithdrawalMicroUsd: z.string().meta({
			description:
				'Requested for withdrawal: hosts may still claim it, but it no longer counts as spendable',
		}),
		outstandingMicroUsd: z.string().meta({
			description: 'Issued to hosts and Snapflow and not claimed yet',
		}),
		spendableMicroUsd: z.string().meta({
			description: 'What new usage may draw on: free less outstanding',
		}),
		computeMicroUsdPerHour: z.string().meta({
			description: 'Sandboxes as they run or sit stopped on their hosts',
		}),
		storageMicroUsdPerHour: z.string().meta({
			description: 'What the organization keeps in Snapflow storage',
		}),
		currentBurnMicroUsdPerHour: z.string(),
		runwaySeconds: z.string().optional().meta({
			description:
				'Seconds the spendable balance lasts at the current burn; absent while nothing burns',
		}),
		state: z.enum(AccountFundingState),
		computeStoppedAt: z.iso.datetime().optional().meta({
			description: 'When compute stopped because the balance ran out',
		}),
		archivesDeleteAt: z.iso.datetime().optional().meta({
			description:
				'When the archives kept since compute stopped are deleted unless the balance is funded again',
		}),
	})
);

export type BillingFundingDto = z.input<typeof billingFundingSchema>;

const billingDailyCostSchema = contract(
	'BillingDailyCostDto',
	z.object({
		date: z.string().meta({ example: '2026-09-04' }),
		totalMicroUsd: z.string(),
	})
);

export type BillingDailyCostDto = z.input<typeof billingDailyCostSchema>;

export const billingOverviewSchema = contract(
	'BillingOverviewDto',
	z.object({
		funding: billingFundingSchema,
		month: billingMoneyBreakdownSchema,
		admissionBlockers: z.array(z.enum(BillingAdmissionBlocker)),
		automaticPayments: automaticPaymentsGapSchema.nullable().meta({
			description:
				'Why Snapflow cannot pay hosts automatically for new sandboxes; null while automatic payments cover them or no funding wallet is linked',
		}),
		daily: z.array(billingDailyCostSchema),
		observedAt: z.iso.datetime(),
	})
);

export type BillingOverviewDto = z.input<typeof billingOverviewSchema>;
