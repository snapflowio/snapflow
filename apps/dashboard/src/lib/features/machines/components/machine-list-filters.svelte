<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { focusFirstControl } from '#lib/components/page/focus-first-control.ts';
import ResourceFilterField from '#lib/components/resource/filter/resource-filter-field.svelte';
import ResourceFilterPanel from '#lib/components/resource/filter/resource-filter-panel.svelte';
import ChipCombobox from '#lib/components/ui/chip/chip-combobox.svelte';
import type { ChipOption } from '#lib/components/ui/chip/chip-selection.ts';
import Switch from '#lib/components/ui/switch.svelte';
import {
	isMachineScheduling,
	isMachineState,
	listedOnlyPatch,
	MACHINE_SCHEDULING_OPTIONS,
	MACHINE_STATE_OPTIONS,
	type MachineFilterPatch,
	type MachineListParams,
} from '#lib/features/machines/lib/list/machine-list-params.ts';

interface MachineListFiltersProps {
	params: MachineListParams;
	locationOptions: readonly ChipOption[];
	showsListing: boolean;
	onChange: (patch: MachineFilterPatch) => void;
	onClear: () => void;
}

let {
	params,
	locationOptions,
	showsListing,
	onChange,
	onClear,
}: MachineListFiltersProps = $props();

const listedId = $props.id();
const active = $derived(
	params.state.length +
		params.location.length +
		params.scheduling.length +
		(params.listed === null ? 0 : 1) >
		0
);

function clear(event: MouseEvent & { currentTarget: HTMLElement }): void {
	const panel = event.currentTarget.parentElement;
	onClear();
	void focusFirstControl(panel);
}
</script>

<ResourceFilterPanel>
	{#if showsListing}
		<div class="flex items-center justify-between gap-3 px-1 py-1">
			<label for={listedId} class="text-(--text-secondary) text-sm">
				Listed only
			</label>
			<Switch
				id={listedId}
				bind:checked={
					() => params.listed !== null,
					(checked) => onChange(listedOnlyPatch(checked))
				}
			/>
		</div>
	{/if}
	<ResourceFilterField label="Status">
		<ChipCombobox
			multiple
			fullWidth
			aria-label="Status"
			placeholder="All states"
			options={MACHINE_STATE_OPTIONS}
			value={params.state}
			onChange={(values) => onChange({ state: values.filter(isMachineState) })}
		/>
	</ResourceFilterField>
	<ResourceFilterField label="Location">
		<ChipCombobox
			multiple
			fullWidth
			aria-label="Location"
			placeholder="All locations"
			options={locationOptions}
			value={params.location}
			onChange={(location) => onChange({ location })}
		/>
	</ResourceFilterField>
	<ResourceFilterField label="Scheduling">
		<ChipCombobox
			multiple
			fullWidth
			aria-label="Scheduling"
			placeholder="All"
			options={MACHINE_SCHEDULING_OPTIONS}
			value={params.scheduling}
			onChange={(values) =>
				onChange({ scheduling: values.filter(isMachineScheduling) })}
		/>
	</ResourceFilterField>
	{#if active}
		<button
			type="button"
			class="h-8 w-full cursor-pointer rounded-md text-(--text-secondary) text-xs outline-none transition-colors hover-hover:bg-surface-active focus-visible:focus-ring"
			onclick={clear}
		>
			Clear all filters
		</button>
	{/if}
</ResourceFilterPanel>
