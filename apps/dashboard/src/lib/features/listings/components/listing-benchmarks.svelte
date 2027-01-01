<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { BYTES_PER_MIB } from '@snapflow/schemas/common/constants/byte.constants';
import { formatByteRate } from '@snapflow/schemas/common/utils/format-bytes.util';
import {
	formatLatency,
	LATENCY_UNIT,
} from '#lib/features/listings/lib/listing-format.ts';
import { mebibytesToGibibytes } from '#lib/features/machines/lib/machine-format.ts';
import { formatCount } from '#lib/utils/format.ts';

interface BenchmarkMetric {
	title: string;
	value: string;
	context?: string;
}

const NOT_MEASURED = '—';
const P99_CONTEXT = 'p99';

function measured(
	value: number | null,
	format: (value: number) => string
): string {
	return value === null ? NOT_MEASURED : format(value);
}

function metric(
	title: string,
	value: number | null,
	format: (value: number) => string,
	context?: string
): BenchmarkMetric {
	return { title, value: measured(value, format), context };
}

const formatTflops = (tflops: number) => `${formatCount(tflops)} TFLOPS`;
const formatMibps = (mibps: number) => formatByteRate(mibps * BYTES_PER_MIB);
const formatMebibytes = (mebibytes: number) =>
	`${mebibytesToGibibytes(mebibytes)} GiB`;
const formatMbps = (mbps: number) => `${formatCount(mbps)} Mbps`;
const formatIops = (iops: number) => `${formatCount(iops)} IOPS`;
const formatMicros = (micros: number) =>
	formatLatency(micros, LATENCY_UNIT.MICROSECONDS);
const formatMillis = (millis: number) =>
	formatLatency(millis, LATENCY_UNIT.MILLISECONDS);
const formatNanos = (nanos: number) =>
	formatLatency(nanos, LATENCY_UNIT.NANOSECONDS);
</script>

<script lang="ts">
import PageSection from '#lib/components/detail/page-section.svelte';
import SectionCard from '#lib/components/detail/section-card.svelte';
import EmptyState from '#lib/components/feedback/empty-state.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import Stat from '#lib/components/stat/stat.svelte';
import StatGroup, { statColumns } from '#lib/components/stat/stat-group.svelte';
import Timestamp from '#lib/components/ui/timestamp.svelte';
import ListingPageFrame from '#lib/features/listings/components/listing-page-frame.svelte';
import { formatResourceShape } from '#lib/features/listings/lib/listing-format.ts';
import { ListingPage } from '#lib/features/listings/lib/listing-navigation.ts';
import { getListingDetail } from '#lib/features/listings/state/listing-detail.svelte.ts';
import Gauge from '~icons/keyline-icons/gauge-two-tone';

const detail = getListingDetail();
const listing = $derived(detail.loaded);
const groups = $derived(
	[
		{
			title: 'CPU',
			items: [
				metric('Score per vCPU', listing.cpuScorePerVcpu, formatCount),
				metric('Single thread', listing.cpuSingleThreadScore, formatCount),
			],
		},
		{
			title: 'Memory',
			items: [
				metric('Bandwidth', listing.memoryBandwidthMibps, formatMibps),
				metric('Latency', listing.memoryLatencyNs, formatNanos),
			],
		},
		{
			title: 'Disk',
			items: [
				metric('Random read', listing.diskRandomReadIops, formatIops),
				metric('Sequential read', listing.diskSequentialMibps, formatMibps),
				metric(
					'Sequential write',
					listing.diskSequentialWriteMibps,
					formatMibps
				),
				metric(
					'Read latency',
					listing.diskReadLatencyMicros,
					formatMicros,
					P99_CONTEXT
				),
				metric(
					'Fsync latency',
					listing.diskFsyncLatencyMicros,
					formatMicros,
					P99_CONTEXT
				),
			],
		},
		{
			title: 'Network',
			items: [
				metric('Download', listing.networkDownlinkMbps, formatMbps),
				metric('Upload', listing.networkUplinkMbps, formatMbps),
				metric('Idle RTT', listing.networkMinRttMs, formatMillis),
				metric('Loaded RTT', listing.networkLoadedRttMs, formatMillis),
				metric('Jitter', listing.networkJitterMs, formatMillis),
			],
		},
		{
			title: 'GPU',
			visible: listing.gpuCount > 0,
			items: [
				metric('Compute', listing.gpuTflops, formatTflops),
				metric('Usable memory', listing.gpuUsableMemoryMiB, formatMebibytes),
				metric('Copy speed', listing.gpuCopyMibps, formatMibps),
			],
		},
	].filter((group) => group.visible !== false)
);
</script>

<ListingPageFrame page={ListingPage.Benchmarks}>
	{#each groups as group (group.title)}
		<PageSection title={group.title}>
			<StatGroup label={group.title} columns={statColumns(group.items.length)}>
				{#each group.items as item (item.title)}
					<Stat label={item.title} value={item.value} context={item.context} />
				{/each}
			</StatGroup>
		</PageSection>
	{/each}
	{#if listing.benchmarkHistory.length > 0}
		<SectionCard title="History" body="flush">
			<SettingsRows>
				{#each listing.benchmarkHistory as passed (passed.completedAt)}
					<SettingsRow label={formatResourceShape(passed.shape)}>
						<Timestamp value={passed.completedAt} />
					</SettingsRow>
				{/each}
			</SettingsRows>
		</SectionCard>
	{:else}
		<PageSection title="History">
			<EmptyState icon={Gauge} title="No passed benchmarks yet" />
		</PageSection>
	{/if}
</ListingPageFrame>
