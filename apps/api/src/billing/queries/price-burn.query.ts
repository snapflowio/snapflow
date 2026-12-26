/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { FilterQuery } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import { MicroUsd } from '../../common/values/micro-usd.value';
import { PlacementPrice } from '../../marketplace/entities/placement-price.entity';
import {
	runningHourlyPrice,
	stoppedHourlyPrice,
} from '../../marketplace/utils/pricing/pricing.util';
import { SERVICE_OWNER_KINDS } from '../../workload/constants/workload.constants';
import { Workload } from '../../workload/entities/workload.entity';
import { BILLING_HOLD } from '../../workload/values/workload-hold-policy.value';
import { priceShape } from '../utils/placement-pricing.util';
import { pricedPlacements } from './placement-price.query';

export interface WorkloadBurn {
	workloadId: string;
	running: boolean;
	hourlyMicroUsd: MicroUsd;
	keptDiskHourlyMicroUsd: MicroUsd;
}

export function hourlyBurn(burns: readonly WorkloadBurn[]): MicroUsd {
	return MicroUsd.sum(burns.map(({ hourlyMicroUsd }) => hourlyMicroUsd));
}

export function keptDiskHourlyBurn(burns: readonly WorkloadBurn[]): MicroUsd {
	return MicroUsd.sum(
		burns.map(({ keptDiskHourlyMicroUsd }) => keptDiskHourlyMicroUsd)
	);
}

export async function workloadBurn(
	manager: EntityManager,
	scope: FilterQuery<PlacementPrice>
): Promise<WorkloadBurn[]> {
	const placementPrices = await manager.find(PlacementPrice, {
		$and: [scope, { endedAt: null }],
	});
	if (placementPrices.length === 0) return [];
	const terms = await pricedPlacements(
		manager,
		placementPrices.map(({ id }) => id)
	);
	const workloads = new Map(
		(
			await manager.find(
				Workload,
				{ id: { $in: placementPrices.map(({ workloadId }) => workloadId) } },
				{ fields: ['id', 'state', 'desiredState', 'ownerKind'] }
			)
		).map((workload) => [workload.id, workload])
	);
	return placementPrices.map((placementPrice) => {
		const recordedPriceTerms = terms.get(placementPrice.id);
		if (!recordedPriceTerms)
			throw new Error(
				`Placement price ${placementPrice.id} has no price terms`
			);
		const workload = workloads.get(placementPrice.workloadId);
		const running =
			workload !== undefined && BILLING_HOLD.holdsCompute(workload);
		const shape = priceShape(placementPrice);
		const stopped = stoppedHourlyPrice(recordedPriceTerms, shape).priceMicroUsd;
		return {
			workloadId: placementPrice.workloadId,
			running,
			hourlyMicroUsd: running
				? runningHourlyPrice(recordedPriceTerms, shape).priceMicroUsd
				: stopped,
			keptDiskHourlyMicroUsd:
				workload && SERVICE_OWNER_KINDS.includes(workload.ownerKind)
					? stopped
					: MicroUsd.ZERO,
		};
	});
}
