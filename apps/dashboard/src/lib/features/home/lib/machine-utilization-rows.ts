/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { HostMachine } from '@snapflow/api-client';
import { machineListingHref } from '#lib/features/machines/lib/machine-listing-link.ts';
import { rentedPercentLabel } from '#lib/features/machines/lib/machine-utilization.ts';
import {
	BASIS_POINTS_PER_PERCENT,
	formatBasisPointsPercent,
	PERCENT_SCALE,
} from '#lib/utils/format.ts';

export const FULL_UTILIZATION_BASIS_POINTS =
	PERCENT_SCALE * BASIS_POINTS_PER_PERCENT;
const IDLE_BASIS_POINTS = 0;

export interface UtilizationRow {
	machineId: string;
	name: string;
	basisPoints: number;
	percentLabel: string;
	href: string;
}

export function utilizationRows(
	machines: readonly HostMachine[]
): UtilizationRow[] {
	return machines
		.flatMap((machine) => {
			const rented = machine.utilization.lastWeek;
			const percentLabel = rentedPercentLabel(rented);
			if (!rented || percentLabel === null) return [];
			return [
				{
					machineId: machine.machineId,
					name: machine.name,
					basisPoints: rented.basisPoints,
					percentLabel,
					href: machineListingHref(machine.machineId),
				},
			];
		})
		.toSorted((left, right) => left.basisPoints - right.basisPoints);
}

export function averageUtilizationLabel(
	rows: readonly UtilizationRow[]
): string {
	if (rows.length === 0) return formatBasisPointsPercent(IDLE_BASIS_POINTS);
	const total = rows.reduce((sum, row) => sum + row.basisPoints, 0);
	return formatBasisPointsPercent(Math.round(total / rows.length));
}
