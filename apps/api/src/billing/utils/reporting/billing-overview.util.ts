/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MILLISECONDS_PER_HOUR } from '@snapflow/schemas/common/constants/time.constants';
import {
	millisecondsBetween,
	toIsoStringOrUndefined,
} from '../../../common/utils/time.util';
import type { MicroUsd } from '../../../common/values/micro-usd.value';
import { toAutomaticPaymentsGapDto } from '../../../settlement/dto/vouchers/automatic-payments.dto';
import type { AutomaticPaymentsGap } from '../../../settlement/types/automatic-payments.types';
import {
	AccountFundingState,
	BillingAdmissionBlocker,
	DEFAULT_BUDGET_WARNING_THRESHOLD_BASIS_POINTS,
} from '../../constants/billing.constants';
import type {
	BillingDailyCostDto,
	BillingFundingDto,
	BillingOverviewDto,
} from '../../dto/billing-overview.dto';
import type { BillingBudget } from '../../entities/billing-budget.entity';
import type { UnfundedDeletions } from '../../queries/unfunded-deletions.query';
import { blockingBudgetLimits, budgetLimits } from '../billing-budget.util';
import type { BillingPeriod } from '../billing-period.util';
import { MINIMUM_FUNDING_CHANGE } from '../funding/funding-change.util';
import {
	type FundingState,
	funded,
	requiredFunding,
} from '../funding/funding-state.util';
import type { FundingStop } from '../funding/funding-stop.util';
import { runwayWarning } from '../funding/runway.util';
import { moneyBreakdown } from './billing-forecast.util';

interface BillingOverviewInputs {
	observedAt: Date;
	month: BillingPeriod;
	budget: BillingBudget | null;
	funding: FundingState;
	stop: FundingStop | null;
	deletions: UnfundedDeletions;
	monthSpend: MicroUsd;
	daily: BillingDailyCostDto[];
	automaticPayments: AutomaticPaymentsGap | null;
}

export function billingOverview(
	inputs: BillingOverviewInputs
): BillingOverviewDto {
	const blockers = admissionBlockers(inputs);
	const limits = budgetLimits(inputs.budget);
	return {
		funding: fundingDto(inputs, blockers),
		month: moneyBreakdown({
			actualMicroUsd: inputs.monthSpend,
			forecastMicroUsd: monthForecast(inputs),
			limitMicroUsd: limits.monthlyLimitMicroUsd,
			warningThresholdBasisPoints:
				inputs.budget?.warningThresholdBasisPoints ??
				DEFAULT_BUDGET_WARNING_THRESHOLD_BASIS_POINTS,
			observationDays: inputs.daily.length,
		}),
		admissionBlockers: blockers,
		automaticPayments: inputs.automaticPayments
			? toAutomaticPaymentsGapDto(inputs.automaticPayments)
			: null,
		daily: inputs.daily,
		observedAt: inputs.observedAt.toISOString(),
	};
}

function admissionBlockers(
	inputs: BillingOverviewInputs
): BillingAdmissionBlocker[] {
	const blockers: BillingAdmissionBlocker[] = [];
	if (!inputs.funding.escrow.walletReady) {
		blockers.push(BillingAdmissionBlocker.FUNDING_REQUIRED);
	} else if (inputs.stop || !funded(inputs.funding, MINIMUM_FUNDING_CHANGE)) {
		blockers.push(BillingAdmissionBlocker.FUNDING_EXHAUSTED);
	}
	const limit = blockingBudgetLimits(inputs.budget).monthlyLimitMicroUsd;
	if (limit !== null && inputs.monthSpend.atLeast(limit)) {
		blockers.push(BillingAdmissionBlocker.MONTHLY_BUDGET_EXHAUSTED);
	}
	if (inputs.automaticPayments) {
		blockers.push(BillingAdmissionBlocker.AUTOMATIC_PAYMENTS_REQUIRED);
	}
	return blockers;
}

function accountState(
	inputs: BillingOverviewInputs,
	blockers: readonly BillingAdmissionBlocker[]
): AccountFundingState {
	if (blockers.length > 0) return AccountFundingState.RESTRICTED;
	return runwayWarning(inputs.funding.runwaySeconds) === null
		? AccountFundingState.HEALTHY
		: AccountFundingState.WARNING;
}

function monthForecast(inputs: BillingOverviewInputs): MicroUsd {
	const remainingMilliseconds = BigInt(
		Math.max(0, millisecondsBetween(inputs.observedAt, inputs.month.end))
	);
	const {
		unpostedMicroUsd,
		computeMicroUsdPerHour,
		volumeMicroUsdPerHour,
		storageMicroUsdPerHour,
	} = inputs.funding;
	return inputs.monthSpend
		.add(unpostedMicroUsd)
		.add(
			computeMicroUsdPerHour
				.add(volumeMicroUsdPerHour)
				.add(storageMicroUsdPerHour)
				.multiply(remainingMilliseconds)
				.divideCeil(BigInt(MILLISECONDS_PER_HOUR))
		);
}

function fundingDto(
	inputs: BillingOverviewInputs,
	blockers: readonly BillingAdmissionBlocker[]
): BillingFundingDto {
	const { funding, stop } = inputs;
	return {
		freeMicroUsd: funding.escrow.freeMicroUsd.toString(),
		pendingWithdrawalMicroUsd:
			funding.escrow.pendingWithdrawalMicroUsd.toString(),
		outstandingMicroUsd: funding.escrow.outstandingMicroUsd.toString(),
		creditMicroUsd: funding.escrow.creditMicroUsd.toString(),
		spendableMicroUsd: funding.escrow.spendableMicroUsd.toString(),
		computeMicroUsdPerHour: funding.computeMicroUsdPerHour.toString(),
		volumeMicroUsdPerHour: funding.volumeMicroUsdPerHour.toString(),
		storageMicroUsdPerHour: funding.storageMicroUsdPerHour.toString(),
		currentBurnMicroUsdPerHour: funding.burnMicroUsdPerHour.toString(),
		runwaySeconds: funding.runwaySeconds?.toString(),
		state: accountState(inputs, blockers),
		storageOwedMicroUsd: funding.owedMicroUsd.toString(),
		returnMicroUsd: stop
			? requiredFunding(funding, MINIMUM_FUNDING_CHANGE).toString()
			: undefined,
		computeStoppedAt: toIsoStringOrUndefined(stop?.computeStoppedAt),
		...inputs.deletions,
	};
}
