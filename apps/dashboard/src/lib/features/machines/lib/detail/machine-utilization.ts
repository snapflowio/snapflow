/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	CapacityUnit,
	MachineUtilization,
	RentedCapacity,
} from '@snapflow/api-client';
import { DISPLAY_LOCALE, formatBasisPointsPercent } from '#lib/utils/format.ts';

type UtilizationWindow = Exclude<keyof MachineUtilization, 'unit'>;

const UNIT_HOURS_FRACTION_DIGITS = 1;
const UNIT_HOURS_FORMAT = new Intl.NumberFormat(DISPLAY_LOCALE, {
	maximumFractionDigits: UNIT_HOURS_FRACTION_DIGITS,
});

const UNIT_HOURS_LABELS: Record<CapacityUnit, string> = {
	gpu: 'GPU-hours',
	vcpu: 'vCPU-hours',
};

const UNIT_LABELS: Record<CapacityUnit, string> = {
	gpu: 'GPUs',
	vcpu: 'vCPUs',
};

export const UTILIZATION_WINDOWS = [
	{ key: 'lastWeek', label: 'Last 7 days' },
	{ key: 'lastMonth', label: 'Last 30 days' },
] as const satisfies readonly { key: UtilizationWindow; label: string }[];

export function rentedPercentLabel(
	rented: RentedCapacity | null
): string | null {
	return rented ? formatBasisPointsPercent(rented.basisPoints) : null;
}

export function rentedCapacityLabel(
	utilization: MachineUtilization,
	window: UtilizationWindow
): string | null {
	const rented = utilization[window];
	if (!rented) return null;
	return `${formatBasisPointsPercent(rented.basisPoints)} · ${UNIT_HOURS_FORMAT.format(rented.unitHours)} ${UNIT_HOURS_LABELS[utilization.unit]}`;
}

export function utilizationInfo(utilization: MachineUtilization): string {
	return `Share of the machine's ${UNIT_LABELS[utilization.unit]} that renters used while it was listed, and the ${UNIT_HOURS_LABELS[utilization.unit]} they rented.`;
}
