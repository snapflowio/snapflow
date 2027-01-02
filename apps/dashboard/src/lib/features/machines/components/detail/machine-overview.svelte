<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Machine } from '@snapflow/api-client';
import {
	type MachineAllocation,
	machineDiskAllocation,
	machineMemoryAllocation,
} from '#lib/features/machines/lib/machine-format.ts';
import { formatCount } from '#lib/utils/format.ts';

const NEVER_CHECKED = 'Never';

const ACROSS_TEAMS_INFO =
	'Workloads with shared CPU from different teams can run on the same cores. On Linux, two teams never run on one core at the same time. On Windows, they can run on the two threads of one core.';

const WITHIN_TEAM_INFO =
	'Each team with shared CPU gets cores of its own. A Linux kernel with core scheduling, such as the one in Ubuntu 26.04, lets teams share cores so more workloads fit.';

interface CapacityRow {
	label: string;
	allocation: MachineAllocation;
}

function capacityRows(machine: Machine): CapacityRow[] {
	return [
		{ label: 'Memory', allocation: machineMemoryAllocation(machine) },
		{ label: 'Disk', allocation: machineDiskAllocation(machine) },
	];
}
</script>

<script lang="ts">
import { createInfiniteQuery } from '@tanstack/svelte-query';
import {
	cursorPageItems,
	cursorPages,
} from '#lib/api/client/cursor-pagination.ts';
import { hostPostingsInfiniteQueryOptions } from '#lib/api/settlement/host-earnings.ts';
import DetailItem from '#lib/components/detail/detail-item.svelte';
import SectionCard from '#lib/components/detail/section-card.svelte';
import type { HeaderAction } from '#lib/components/page/header-actions.ts';
import EmptyCell from '#lib/components/resource/table/empty-cell.svelte';
import SettingsCopyRow from '#lib/components/settings/settings-copy-row.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import Stat from '#lib/components/stat/stat.svelte';
import StatGroup from '#lib/components/stat/stat-group.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import Meter from '#lib/components/ui/meter.svelte';
import Money from '#lib/components/ui/money.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import Timestamp from '#lib/components/ui/timestamp.svelte';
import { earningsViewHref } from '#lib/features/earnings/lib/earnings-links.ts';
import { EarningsView } from '#lib/features/earnings/lib/earnings-params.ts';
import { locationLabel } from '#lib/features/locations/lib/location-format.ts';
import MachineGpuSection from '#lib/features/machines/components/detail/machine-gpu-section.svelte';
import MachinePageFrame from '#lib/features/machines/components/detail/machine-page-frame.svelte';
import {
	MachineAttentionKind,
	machineAttention,
} from '#lib/features/machines/lib/detail/machine-attention.ts';
import { machineIsolationKind } from '#lib/features/machines/lib/detail/machine-isolation.ts';
import { isListed } from '#lib/features/machines/lib/listing/machine-listing-status.ts';
import { machineCpuAllocation } from '#lib/features/machines/lib/machine-format.ts';
import {
	MachinePage,
	machinePageHref,
} from '#lib/features/machines/lib/machine-routes.ts';
import { HostPayoutReadiness } from '#lib/features/machines/state/host-payout-readiness.svelte.ts';
import { getMachineDetail } from '#lib/features/machines/state/machine-detail.svelte.ts';
import Globe from '~icons/keyline-icons/globe-two-tone';

const detail = getMachineDetail();
const payout = new HostPayoutReadiness();
const machine = $derived(detail.machine);
const showsEarnings = $derived(payout.canRead);
const postings = createInfiniteQuery(() => ({
	...hostPostingsInfiniteQueryOptions(machine.id),
	...cursorPages,
	enabled: showsEarnings,
}));
const cpu = $derived(machineCpuAllocation(machine));
const rows = $derived(capacityRows(machine));
const isolation = $derived(machineIsolationKind(machine));
const attention = $derived(machineAttention(machine, detail.trust.data));
const lastPosting = $derived(
	cursorPageItems(postings.data).find((posting) => posting.postedAt)
);
const canList = $derived(
	detail.canWriteListings &&
		detail.host !== undefined &&
		!isListed(detail.host) &&
		detail.host.currentPriceCard !== null &&
		payout.ready === true
);

const pageActions: readonly HeaderAction[] = $derived(
	canList
		? [
				{
					id: 'list-machine',
					kind: 'primary',
					label: 'List machine',
					icon: Globe,
					href: machinePageHref(machine.id, MachinePage.Listing),
				},
			]
		: []
);
</script>

{#snippet healthAction()}
	<Chip
		size="compact"
		variant="secondary"
		href={machinePageHref(machine.id, MachinePage.Health)}
	>
		Open health
	</Chip>
{/snippet}

<MachinePageFrame page={MachinePage.Overview} actions={pageActions}>
	{#if attention}
		<Notice
			tone={attention.tone}
			title={attention.title}
			info={attention.info}
			description={attention.description}
			action={attention.tone === 'info' ||
			attention.kind === MachineAttentionKind.Revocation ||
			attention.kind === MachineAttentionKind.StaffPause
				? undefined
				: healthAction}
		/>
	{/if}

	<StatGroup label="Machine overview">
		<Stat
			size="lg"
			label="Capacity"
			value={formatCount(cpu.allocated)}
			unit={`of ${formatCount(cpu.total)} vCPU`}
		>
			{#snippet body()}
				<Meter
					label="CPU allocated"
					value={cpu.allocated}
					maximum={cpu.total}
					valueText={cpu.label}
				/>
				<dl class="mt-auto flex flex-col">
					{#each rows as row (row.label)}
						<DetailItem label={row.label} value={row.allocation.label} />
					{/each}
				</dl>
			{/snippet}
		</Stat>
		<Stat
			size="lg"
			label="Workload"
			value={formatCount(machine.currentStartedWorkloads ?? 0)}
			unit="running"
		>
			{#snippet body()}
				<dl class="mt-auto flex flex-col">
					<DetailItem
						label="Snapshots"
						value={formatCount(machine.currentSnapshotCount ?? 0)}
					/>
				</dl>
			{/snippet}
		</Stat>
		{#if showsEarnings}
			<Stat
				size="lg"
				label="Last posting"
				href={earningsViewHref(EarningsView.Postings, machine.id)}
				hrefLabel="View postings"
				loading={postings.isLoading}
			>
				{#if lastPosting}
					<Money microUsd={lastPosting.amountMicroUsd} />
				{:else}
					<EmptyCell />
				{/if}
				{#snippet body()}
					<dl class="mt-auto flex flex-col">
						<DetailItem label="Posted">
							{#if lastPosting?.postedAt}
								<Timestamp value={lastPosting.postedAt} />
							{:else}
								<EmptyCell />
							{/if}
						</DetailItem>
						<DetailItem label="Unlocks">
							{#if lastPosting}
								<Timestamp value={lastPosting.unlockAt} />
							{:else}
								<EmptyCell />
							{/if}
						</DetailItem>
					</dl>
				{/snippet}
			</Stat>
		{:else}
			<Stat
				size="lg"
				label="Location"
				value={locationLabel(machine.location)}
			/>
		{/if}
	</StatGroup>

	{#if machine.gpuCards.length > 0}
		<MachineGpuSection />
	{/if}

	<SectionCard title="Details" body="flush">
		<SettingsRows>
			<SettingsCopyRow
				label="Machine ID"
				value={machine.id}
				copyLabel="Copy machine ID"
			/>
			<SettingsRow label="Location">
				{locationLabel(machine.location)}
			</SettingsRow>
			<SettingsRow
				label="Shared CPU"
				info={machine.sharesCoresAcrossTeams
					? ACROSS_TEAMS_INFO
					: WITHIN_TEAM_INFO}
			>
				{machine.sharesCoresAcrossTeams ? 'Across teams' : 'Within each team'}
			</SettingsRow>
			{#if isolation}
				<SettingsRow label="Isolation" info={isolation.info}>
					{isolation.label}
				</SettingsRow>
			{/if}
			<SettingsRow label="Version">
				{#if machine.appVersion}
					<span class="font-mono text-xs">{machine.appVersion}</span>
				{:else}
					<EmptyCell />
				{/if}
			</SettingsRow>
			<SettingsRow label="Last checked">
				{#if machine.lastChecked}
					<Timestamp value={machine.lastChecked} />
				{:else}
					<span class="text-(--text-subtle)">{NEVER_CHECKED}</span>
				{/if}
			</SettingsRow>
			<SettingsRow label="Registered">
				<Timestamp value={machine.createdAt} />
			</SettingsRow>
		</SettingsRows>
	</SectionCard>
</MachinePageFrame>
