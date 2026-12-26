<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type {
	OrganizationUsageOverview,
	QuotaUsageOverview,
} from '@snapflow/api-client';
import { formatBytes } from '@snapflow/schemas/common/utils/format-bytes.util';
import { QUOTA_WARNING_RATIO } from '#lib/components/ui/meter.svelte';

type CurrentKey = Extract<keyof QuotaUsageOverview, `current${string}Usage`>;
type MaximumKey = Extract<keyof QuotaUsageOverview, `total${string}Quota`>;
type PerWorkloadKey =
	| 'maxCpuPerWorkload'
	| 'maxMemoryPerWorkload'
	| 'maxDiskPerWorkload';

interface UsageMetric {
	label: string;
	unit: string;
	current: CurrentKey;
	maximum: MaximumKey;
	perWorkload?: PerWorkloadKey;
}

interface UsageRow {
	id: string;
	label: string;
	current: number;
	maximum: number;
	valueText: string;
	description?: string;
}

type UsageLevel = 'normal' | 'warning' | 'limit';

const STORAGE_ROW_ID = 'storage';
const STORAGE_DESCRIPTION =
	'Archived sandboxes, snapshots, volume backups and kept service versions.';

const USAGE_METRICS: readonly UsageMetric[] = [
	{
		label: 'vCPU',
		unit: 'vCPUs',
		current: 'currentCpuUsage',
		maximum: 'totalCpuQuota',
		perWorkload: 'maxCpuPerWorkload',
	},
	{
		label: 'Memory',
		unit: 'GiB',
		current: 'currentMemoryUsage',
		maximum: 'totalMemoryQuota',
		perWorkload: 'maxMemoryPerWorkload',
	},
	{
		label: 'Disk',
		unit: 'GiB',
		current: 'currentDiskUsage',
		maximum: 'totalDiskQuota',
		perWorkload: 'maxDiskPerWorkload',
	},
	{
		label: 'GPU',
		unit: 'GPUs',
		current: 'currentGpuUsage',
		maximum: 'totalGpuQuota',
	},
];

function quotaRows(quota: QuotaUsageOverview): UsageRow[] {
	return USAGE_METRICS.flatMap((metric) => {
		const current = quota[metric.current];
		const maximum = quota[metric.maximum];
		if (maximum <= 0 && current <= 0) return [];
		const perWorkload = metric.perWorkload ? quota[metric.perWorkload] : null;
		return [
			{
				id: metric.current,
				label: metric.label,
				current,
				maximum,
				valueText: `${current} / ${maximum} ${metric.unit}`,
				description:
					perWorkload === null
						? undefined
						: `Up to ${perWorkload} ${metric.unit} per workload.`,
			},
		];
	});
}

function usageRows(usage: OrganizationUsageOverview): UsageRow[] {
	const stored = Number(usage.storedBytes);
	const cap = Number(usage.storageCapBytes);
	return [
		...quotaRows(usage.quotaUsage),
		{
			id: STORAGE_ROW_ID,
			label: 'Snapflow storage',
			current: stored,
			maximum: cap,
			valueText: `${formatBytes(stored)} / ${formatBytes(cap)}`,
			description: STORAGE_DESCRIPTION,
		},
	];
}

function usageLevel(row: UsageRow): UsageLevel {
	if (row.maximum <= 0) return row.current > 0 ? 'limit' : 'normal';
	const ratio = row.current / row.maximum;
	if (ratio >= 1) return 'limit';
	return ratio >= QUOTA_WARNING_RATIO ? 'warning' : 'normal';
}
</script>

<script lang="ts">
import SectionCard from '#lib/components/detail/section-card.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import Badge from '#lib/components/ui/badge.svelte';
import Meter from '#lib/components/ui/meter.svelte';
import { cn } from '#lib/utils/utils.ts';

interface OrganizationUsageRowsProps {
	usage: OrganizationUsageOverview;
}

let { usage }: OrganizationUsageRowsProps = $props();

const rows = $derived(usageRows(usage));
</script>

<SectionCard
	title="Usage"
	info="Running and stopped sandboxes and services count against the limits of your tier or your custom limits, whichever is higher."
>
	{#each rows as row (row.id)}
		{const level = $derived(usageLevel(row))}
		<SettingsRow label={row.label} description={row.description}>
			<div class="flex items-center gap-4">
				{#if level === 'limit'}
					<Badge size="sm" variant="error">At limit</Badge>
				{:else if level === 'warning'}
					<Badge size="sm" variant="warning">Near limit</Badge>
				{/if}
				<span
					class={cn(
						'text-sm tabular-nums',
						level === 'warning' ? 'text-(--warning)' : 'text-(--text-primary)'
					)}
				>
					{row.valueText}
				</span>
				<Meter
					label={`${row.label} in use`}
					value={row.current}
					maximum={row.maximum}
					valueText={row.valueText}
					tone={level === 'limit' ? 'error' : 'auto'}
					class="w-24 max-md:hidden"
				/>
			</div>
		</SettingsRow>
	{/each}
</SectionCard>
