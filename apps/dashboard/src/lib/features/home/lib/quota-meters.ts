/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	OrganizationUsageOverview,
	QuotaUsageOverview,
} from '@snapflow/api-client';
import { formatBytes } from '@snapflow/schemas/common/utils/format-bytes.util';
import { formatCount, PERCENT_SCALE } from '#lib/utils/format.ts';

type CurrentKey = Extract<keyof QuotaUsageOverview, `current${string}Usage`>;
type MaximumKey = Extract<keyof QuotaUsageOverview, `total${string}Quota`>;

interface QuotaMetric {
	id: string;
	label: string;
	unit: string;
	current: CurrentKey;
	maximum: MaximumKey;
}

export interface QuotaMeter {
	id: string;
	label: string;
	current: number;
	maximum: number;
	valueText: string;
	percent: number;
}

const NOT_AVAILABLE = 'Not available';
const STORAGE_METER_ID = 'storage';
const STORAGE_LABEL = 'Storage';

const QUOTA_METRICS: readonly QuotaMetric[] = [
	{
		id: 'cpu',
		label: 'vCPU',
		unit: 'vCPUs',
		current: 'currentCpuUsage',
		maximum: 'totalCpuQuota',
	},
	{
		id: 'memory',
		label: 'Memory',
		unit: 'GiB',
		current: 'currentMemoryUsage',
		maximum: 'totalMemoryQuota',
	},
	{
		id: 'gpu',
		label: 'GPU',
		unit: 'GPUs',
		current: 'currentGpuUsage',
		maximum: 'totalGpuQuota',
	},
];

function percentOf(current: number, maximum: number): number {
	if (maximum <= 0) return 0;
	return (current / maximum) * PERCENT_SCALE;
}

function quotaMeter(
	quota: QuotaUsageOverview,
	metric: QuotaMetric
): QuotaMeter {
	const current = quota[metric.current];
	const maximum = quota[metric.maximum];
	return {
		id: metric.id,
		label: metric.label,
		current,
		maximum,
		valueText:
			maximum <= 0 && current <= 0
				? NOT_AVAILABLE
				: `${formatCount(current)} / ${formatCount(maximum)} ${metric.unit}`,
		percent: percentOf(current, maximum),
	};
}

export function quotaMeters(usage: OrganizationUsageOverview): QuotaMeter[] {
	const stored = Number(usage.storedBytes);
	const cap = Number(usage.storageCapBytes);
	return [
		...QUOTA_METRICS.map((metric) => quotaMeter(usage.quotaUsage, metric)),
		{
			id: STORAGE_METER_ID,
			label: STORAGE_LABEL,
			current: stored,
			maximum: cap,
			valueText: `${formatBytes(stored)} / ${formatBytes(cap)}`,
			percent: percentOf(stored, cap),
		},
	];
}

export function busiestMeter(meters: readonly QuotaMeter[]): QuotaMeter | null {
	return meters.reduce<QuotaMeter | null>(
		(busiest, meter) =>
			meter.maximum > 0 && (!busiest || meter.percent > busiest.percent)
				? meter
				: busiest,
		null
	);
}
