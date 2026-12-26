/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MILLISECONDS_PER_HOUR } from '@snapflow/schemas/common/constants/time.constants';
import { MicroUsd } from '../../../common/values/micro-usd.value';
import type { ResourceShapeFields } from '../../../common/values/resource-shape.value';
import type { PriceTerms } from '../../../marketplace/types/pricing.types';
import {
	runningHourlyPrice,
	stoppedHourlyPrice,
} from '../../../marketplace/utils/pricing/pricing.util';
import { SERVICE_OWNER_KINDS } from '../../../workload/constants/workload.constants';
import type { WorkloadOwnerKind } from '../../../workload/enums/workload-owner-kind.enum';
import { MINIMUM_BILLABLE_HOURLY_MICRO_USD } from '../../constants/billing-admission.constants';
import {
	volumePriceTerms,
	volumeRates,
	volumeUsageCharge,
} from '../volume-usage-charge.util';

export interface FundingChange {
	hourlyMicroUsd: MicroUsd;
	diskHourlyMicroUsd: MicroUsd;
	releasedWorkloadIds: readonly string[];
}

interface StartingLoad {
	shape: ResourceShapeFields;
	ownerKind: WorkloadOwnerKind | undefined;
	volumeGiB: number;
	volumeFeeBasisPoints: number;
	replicas?: number;
	releasedWorkloadIds?: readonly string[];
}

export const NO_FUNDING_CHANGE: Readonly<FundingChange> = {
	hourlyMicroUsd: MicroUsd.ZERO,
	diskHourlyMicroUsd: MicroUsd.ZERO,
	releasedWorkloadIds: [],
};

export const MINIMUM_FUNDING_CHANGE: Readonly<FundingChange> = {
	...NO_FUNDING_CHANGE,
	hourlyMicroUsd: MINIMUM_BILLABLE_HOURLY_MICRO_USD,
};

function keepsDiskWhenStopped(
	ownerKind: WorkloadOwnerKind | undefined
): boolean {
	return ownerKind !== undefined && SERVICE_OWNER_KINDS.includes(ownerKind);
}

export function volumeHourlyMicroUsd(
	terms: PriceTerms,
	sizeGiB: number
): MicroUsd {
	return volumeUsageCharge(terms, sizeGiB, BigInt(MILLISECONDS_PER_HOUR)).price
		.priceMicroUsd;
}

export function startingChange(
	terms: PriceTerms,
	{
		shape,
		ownerKind,
		volumeGiB,
		volumeFeeBasisPoints,
		replicas = 1,
		releasedWorkloadIds = [],
	}: StartingLoad
): FundingChange {
	const copies = BigInt(replicas);
	const volumes = volumeHourlyMicroUsd(
		volumePriceTerms(
			volumeRates(
				{ diskGibMonthMicroUsd: terms.supply.diskGibMonthMicroUsd.toString() },
				volumeFeeBasisPoints
			)
		),
		volumeGiB
	);
	const keptDisk = keepsDiskWhenStopped(ownerKind)
		? stoppedHourlyPrice(terms, shape).priceMicroUsd.multiply(copies)
		: MicroUsd.ZERO;
	return {
		hourlyMicroUsd: runningHourlyPrice(terms, shape)
			.priceMicroUsd.multiply(copies)
			.add(volumes),
		diskHourlyMicroUsd: keptDisk.add(volumes),
		releasedWorkloadIds,
	};
}
