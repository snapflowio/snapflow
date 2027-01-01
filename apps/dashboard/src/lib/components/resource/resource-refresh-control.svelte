<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import {
	REFRESH_INTERVALS,
	type ResourceRefreshInterval,
} from './resource-refresh.ts';

const REFRESH_OPTIONS = REFRESH_INTERVALS.map(({ label, value }) => ({
	label,
	value,
}));

interface ResourceRefreshControlProps {
	isRefreshing: boolean;
	onIntervalChange: (interval: ResourceRefreshInterval) => void;
	onRefresh: () => void;
	pausedReason?: string;
	value: ResourceRefreshInterval;
}
</script>

<script lang="ts">
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipDropdown from '#lib/components/ui/chip/chip-dropdown.svelte';
import RefreshCw from '~icons/keyline-icons/refresh-cw-two-tone';

let {
	isRefreshing,
	onIntervalChange,
	onRefresh,
	pausedReason,
	value,
}: ResourceRefreshControlProps = $props();

const pausedId = $props.id();

const selectedValue = $derived(
	REFRESH_INTERVALS.find((option) => option.milliseconds === value)?.value ??
		'off'
);

function selectInterval(nextValue: string) {
	const interval = REFRESH_INTERVALS.find(
		(option) => option.value === nextValue
	);
	if (interval) onIntervalChange(interval.milliseconds);
}
</script>

<div class="flex shrink-0 flex-nowrap items-center gap-2">
	<Chip
		size="compact"
		loading={isRefreshing}
		leftIcon={RefreshCw}
		disabled={isRefreshing}
		onclick={onRefresh}
	>
		Refresh
	</Chip>
	<ChipDropdown
		aria-label="Automatic refresh interval"
		matchTriggerWidth={false}
		options={REFRESH_OPTIONS}
		value={selectedValue}
		onChange={selectInterval}
		size="compact"
		aria-describedby={pausedReason ? pausedId : undefined}
	/>
	{#if pausedReason}
		<span id={pausedId} class="text-(--text-muted) text-xs"
			>{pausedReason}</span
		>
	{/if}
</div>
