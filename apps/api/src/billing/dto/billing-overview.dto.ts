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
import { automaticPaymentsGapSchema } from '../../settlement/dto/vouchers/automatic-payments.dto';
import {
	AccountFundingState,
	BillingAdmissionBlocker,
	BillingForecastConfidence,
} from '../constants/billing.constants';

const billingMoneyBreakdownSchema = contract(
	'BillingMoneyBreakdown',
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
	'BillingFunding',
	z.object({
		freeMicroUsd: z
			.string()
			.meta({ description: 'Free escrow balance of the team wallet' }),
		pendingWithdrawalMicroUsd: z.string().meta({
			description:
				'Requested for withdrawal: hosts may still claim it, but it no longer counts as spendable',
		}),
		outstandingMicroUsd: z.string().meta({
			description: 'Issued to hosts and Snapflow and not claimed yet',
		}),
		creditMicroUsd: z.string().meta({
			description:
				'Credit from refunds and corrections that usage has not used up yet. New usage draws on it before the free balance; it cannot be withdrawn',
		}),
		spendableMicroUsd: z.string().meta({
			description:
				'What new usage may draw on: free plus unused credit, less outstanding',
		}),
		computeMicroUsdPerHour: z.string().meta({
			description:
				'Services and sandboxes as they run or sit stopped on their hosts',
		}),
		volumeMicroUsdPerHour: z.string().meta({
			description: 'Volumes kept on machines',
		}),
		storageMicroUsdPerHour: z.string().meta({
			description: 'What the organization keeps in Snapflow storage',
		}),
		storageOwedMicroUsd: z.string().meta({
			description:
				'Snapflow storage that is due and not paid yet: the fees of the time compute was stopped, taken once the balance is funded again, and charges that automatic payments have not covered',
		}),
		returnMicroUsd: z.string().optional().meta({
			description:
				'What the spendable balance must hold to start compute again: an hour of what was running, the reserve for the kept disks and the storage owed; absent while compute is not stopped',
		}),
		currentBurnMicroUsdPerHour: z.string(),
		runwaySeconds: z.string().optional().meta({
			description:
				'Seconds until compute stops at the current burn; absent while nothing burns',
		}),
		state: z.enum(AccountFundingState),
		computeStoppedAt: z.iso.datetime().optional().meta({
			description: 'When compute stopped because the balance ran out',
		}),
		disksReleaseAt: z.iso.datetime().optional().meta({
			description:
				'When disks and volumes are released unless the balance is funded again; absent when there are none',
		}),
		storedDataDeleteAt: z.iso.datetime().optional().meta({
			description:
				'When stored data above the free allowance is deleted unless the balance is funded again; absent when nothing is above it',
		}),
	})
);

export type BillingFundingDto = z.input<typeof billingFundingSchema>;

const billingDailyCostSchema = contract(
	'BillingDailyCost',
	z.object({
		date: z.string().meta({ example: '2026-09-04' }),
		totalMicroUsd: z.string(),
	})
);

export type BillingDailyCostDto = z.input<typeof billingDailyCostSchema>;

export const billingOverviewSchema = contract(
	'BillingOverview',
	z.object({
		funding: billingFundingSchema,
		month: billingMoneyBreakdownSchema,
		admissionBlockers: z.array(z.enum(BillingAdmissionBlocker)),
		automaticPayments: automaticPaymentsGapSchema.nullable().meta({
			description:
				'Why new sandboxes cannot start or be funded automatically; null while automatic payments cover them or the team has no wallet',
		}),
		daily: z.array(billingDailyCostSchema),
		observedAt: z.iso.datetime(),
	})
);

export type BillingOverviewDto = z.input<typeof billingOverviewSchema>;
