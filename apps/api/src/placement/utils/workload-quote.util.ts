/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { HOURS_PER_DAY } from '@snapflow/schemas/common/constants/time.constants';
import type { BillingRestriction } from '../../billing/enums/billing-restriction.enum';
import type { MicroUsd } from '../../common/values/micro-usd.value';
import type { ResourceShapeFields } from '../../common/values/resource-shape.value';
import { HOURS_PER_BILLING_MONTH } from '../../marketplace/constants/pricing.constants';
import type { MachineUnavailableReason } from '../../marketplace/enums/machine-unavailable-reason.enum';
import type { PlacementKind } from '../../marketplace/enums/placement-kind.enum';
import type { PriceTerms } from '../../marketplace/types/pricing.types';
import {
	runningHourlyPrice,
	stoppedHourlyPrice,
} from '../../marketplace/utils/pricing/pricing.util';
import type { QuoteDto } from '../../workload/dto/quote.dto';

export interface QuotedMachine {
	machineId: string;
	priceCardId: string | null;
}

interface QuoteContext {
	placementKind: PlacementKind;
	wholeMachine: boolean;
	eligibleMachineCount: number;
	priceLockDays: number;
	minimumFundingMicroUsd: MicroUsd;
	wholeMachineHourlyPrice: bigint | null;
	machine?: QuotedMachine;
	unavailableReason?: MachineUnavailableReason;
	billingRestriction?: BillingRestriction;
}

export function workloadQuote(
	terms: PriceTerms,
	shape: ResourceShapeFields,
	context: QuoteContext
): QuoteDto {
	const hourly = runningHourlyPrice(terms, shape);
	return {
		placementKind: context.placementKind,
		wholeMachine: context.wholeMachine,
		available:
			context.unavailableReason === undefined &&
			context.billingRestriction === undefined,
		unavailableReason: context.unavailableReason,
		billingRestriction: context.billingRestriction,
		eligibleMachineCount: context.eligibleMachineCount,
		machineId: context.machine?.machineId,
		priceCardId: context.machine?.priceCardId ?? undefined,
		hourlyPriceMicroUsd: hourly.priceMicroUsd.toString(),
		stoppedHourlyPriceMicroUsd: stoppedHourlyPrice(
			terms,
			shape
		).priceMicroUsd.toString(),
		dailyPriceMicroUsd: hourly.priceMicroUsd
			.multiply(BigInt(HOURS_PER_DAY))
			.toString(),
		monthlyPriceMicroUsd: hourly.priceMicroUsd
			.multiply(HOURS_PER_BILLING_MONTH)
			.toString(),
		minimumFundingMicroUsd: context.minimumFundingMicroUsd.toString(),
		wholeMachineHourlyPriceMicroUsd:
			context.wholeMachineHourlyPrice?.toString(),
		priceLockDays: context.priceLockDays,
	};
}
