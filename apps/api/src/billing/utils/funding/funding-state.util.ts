/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MicroUsd } from '../../../common/values/micro-usd.value';
import type { EscrowFunding } from '../../../settlement/queries/funds/escrow-funding.query';
import { FUNDING_POLICY } from '../../constants/funding.constants';
import type { PlatformOwed } from '../../queries/platform-owed.query';
import {
	hourlyBurn,
	keptDiskHourlyBurn,
	type WorkloadBurn,
} from '../../queries/price-burn.query';
import { withConsumptionTax } from '../billing-profile/consumption-tax.util';
import type { FundingChange } from './funding-change.util';
import {
	coverageMicroUsd,
	diskReserveMicroUsd,
	exhaustionMicroUsd,
	runwaySeconds,
} from './runway.util';

interface FundingInputs extends PlatformOwed {
	chainNow: Date;
	escrow: EscrowFunding;
	placementPrices: WorkloadBurn[];
	volumeMicroUsdPerHour: MicroUsd;
	storageMicroUsdPerHour: MicroUsd;
	resumeMicroUsd: MicroUsd;
	taxRateBasisPoints: number | null;
}

export interface FundingState extends FundingInputs {
	computeMicroUsdPerHour: MicroUsd;
	burnMicroUsdPerHour: MicroUsd;
	keptDiskMicroUsdPerHour: MicroUsd;
	diskReserveMicroUsd: MicroUsd;
	exhaustionMicroUsd: MicroUsd;
	stopLevelMicroUsd: MicroUsd;
	runwaySeconds: bigint | null;
}

export function fundingState(inputs: FundingInputs): FundingState {
	const computeMicroUsdPerHour = hourlyBurn(inputs.placementPrices);
	const burnMicroUsdPerHour = withConsumptionTax(
		computeMicroUsdPerHour
			.add(inputs.volumeMicroUsdPerHour)
			.add(inputs.storageMicroUsdPerHour),
		inputs.taxRateBasisPoints
	);
	const keptDiskMicroUsdPerHour = withConsumptionTax(
		inputs.volumeMicroUsdPerHour.add(
			keptDiskHourlyBurn(inputs.placementPrices)
		),
		inputs.taxRateBasisPoints
	);
	const diskReserve = diskReserveMicroUsd(keptDiskMicroUsdPerHour);
	const setAside = diskReserve.add(inputs.owedMicroUsd);
	const exhaustion = exhaustionMicroUsd(burnMicroUsdPerHour);
	return {
		...inputs,
		computeMicroUsdPerHour,
		burnMicroUsdPerHour,
		keptDiskMicroUsdPerHour,
		diskReserveMicroUsd: diskReserve,
		exhaustionMicroUsd: exhaustion,
		stopLevelMicroUsd: exhaustion.add(setAside),
		runwaySeconds: runwaySeconds(
			inputs.escrow.spendableMicroUsd.subtract(setAside),
			burnMicroUsdPerHour
		),
	};
}

export function requiredFunding(
	state: FundingState,
	change: FundingChange
): MicroUsd {
	const released = state.placementPrices.filter(({ workloadId }) =>
		change.releasedWorkloadIds.includes(workloadId)
	);
	const tax = state.taxRateBasisPoints;
	return coverageMicroUsd(
		state.burnMicroUsdPerHour
			.subtract(withConsumptionTax(hourlyBurn(released), tax))
			.add(withConsumptionTax(change.hourlyMicroUsd, tax)),
		FUNDING_POLICY.startCoverageSeconds
	)
		.max(state.resumeMicroUsd)
		.add(state.owedMicroUsd)
		.add(
			diskReserveMicroUsd(
				state.keptDiskMicroUsdPerHour
					.subtract(withConsumptionTax(keptDiskHourlyBurn(released), tax))
					.add(withConsumptionTax(change.diskHourlyMicroUsd, tax))
			)
		);
}

export function funded(state: FundingState, change: FundingChange): boolean {
	return (
		state.escrow.walletReady &&
		state.escrow.spendableMicroUsd.atLeast(requiredFunding(state, change))
	);
}

export function computeExhausted(state: FundingState): boolean {
	return state.escrow.spendableMicroUsd.lessThan(state.stopLevelMicroUsd);
}
