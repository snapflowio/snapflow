<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { GpuConnection, MachineTier } from '@snapflow/api-client';
import {
	GPU_CONNECTION_LABELS,
	MACHINE_CATEGORY_LABELS,
	MACHINE_CATEGORY_ORDER,
	MACHINE_TIER_LABELS,
	MACHINE_TIER_ORDER,
} from '#lib/features/listings/lib/listing-format.ts';
import {
	VIRTUAL_MACHINES_ONLY_LABEL,
	WITHOUT_GPU,
} from '#lib/features/listings/lib/machine-browse-params.ts';
import {
	FIRST_GPU,
	NO_GPU,
} from '#lib/features/listings/lib/machine-filters.ts';
import {
	gpuCardOptions,
	RENTAL_TYPE_OPTIONS,
	type RentalType,
} from '#lib/features/workloads/lib/gpu.ts';

const ANY = 'any';
const CATEGORY_OPTIONS = [
	{ value: ANY, label: 'All' },
	...MACHINE_CATEGORY_ORDER.map((category) => ({
		value: category,
		label: MACHINE_CATEGORY_LABELS[category],
	})),
];
const TIER_OPTIONS = [
	{ value: ANY, label: 'Any tier' },
	...MACHINE_TIER_ORDER.filter((tier) => tier !== MachineTier.Private).map(
		(tier) => ({ value: tier, label: `${MACHINE_TIER_LABELS[tier]} or better` })
	),
];
const GPU_MODEL_OPTIONS = gpuCardOptions(undefined);
const GPU_CONNECTION_OPTIONS = [
	{ value: ANY, label: 'Any' },
	...Object.values(GpuConnection).map((connection) => ({
		value: connection,
		label: GPU_CONNECTION_LABELS[connection],
	})),
];
const RENTAL_TYPE_FILTER_OPTIONS = [
	{ value: ANY, label: 'Any' },
	...RENTAL_TYPE_OPTIONS,
];
const VCPU_PRESETS = ['1', '2', '4', '8', '16', '32', '64'];
const MEMORY_PRESETS = ['1', '2', '4', '8', '16', '32', '64', '128', '256'];
const DISK_PRESETS = ['10', '20', '50', '100', '250', '500', '1000'];
const GPU_PRESETS = [NO_GPU, FIRST_GPU, '2', '4', '8'];
const VRAM_PRESETS = ['8', '12', '16', '24', '32'];
const RELIABILITY_PRESETS = ['90', '95', '99', '99.9'];
const TIER_VALUES = new Set<string>(Object.values(MachineTier));

function isRentalType(value: string): value is RentalType {
	return RENTAL_TYPE_OPTIONS.some((option) => option.value === value);
}

function findGpuConnection(value: string): GpuConnection | null {
	return (
		Object.values(GpuConnection).find((connection) => connection === value) ??
		null
	);
}

function isMachineTier(value: string): value is MachineTier {
	return TIER_VALUES.has(value);
}

function presetOptions(
	presets: readonly string[],
	current: string,
	format: (value: string) => string
) {
	const values =
		current && !presets.includes(current) && Number.isFinite(Number(current))
			? [...presets, current].sort((a, b) => Number(a) - Number(b))
			: presets;
	return values.map((value) => ({ value, label: format(value) }));
}
</script>

<script lang="ts">
import ResourceFilterField from '#lib/components/resource/filter/resource-filter-field.svelte';
import ResourceFilterToggle from '#lib/components/resource/filter/resource-filter-toggle.svelte';
import ChipCombobox from '#lib/components/ui/chip/chip-combobox.svelte';
import ChipDropdown from '#lib/components/ui/chip/chip-dropdown.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ChipInputPrefix from '#lib/components/ui/chip/chip-input-prefix.svelte';
import ChipInputSuffix from '#lib/components/ui/chip/chip-input-suffix.svelte';
import type { MachineBrowser } from '#lib/features/listings/state/machine-browser.svelte.ts';
import GeolocationAttribution from '#lib/features/locations/components/geolocation-attribution.svelte';
import {
	CPU_CLASS_OPTIONS,
	isCpuClass,
} from '#lib/features/workloads/lib/cpu-class.ts';
import ListingFilterSection from './listing-filter-section.svelte';

interface MachineListFiltersProps {
	browser: MachineBrowser;
}

let { browser }: MachineListFiltersProps = $props();

const params = $derived(browser.params);
const vcpuOptions = $derived(
	presetOptions(VCPU_PRESETS, params.cpu, (value) => `${value} vCPU`)
);
const memoryOptions = $derived(
	presetOptions(MEMORY_PRESETS, params.memoryGiB, (value) => `${value} GiB`)
);
const diskOptions = $derived(
	presetOptions(DISK_PRESETS, params.diskGiB, (value) => `${value} GiB`)
);
const gpuOptions = $derived(
	presetOptions(GPU_PRESETS, params.gpu, (value) =>
		value === NO_GPU ? 'None' : `${value} GPU`
	)
);
const vramOptions = $derived([
	{ value: ANY, label: 'Any' },
	...presetOptions(
		VRAM_PRESETS,
		params.minimumGpuMemoryGiB,
		(value) => `${value} GiB or more`
	),
]);
const reliabilityOptions = $derived([
	{ value: ANY, label: 'Any' },
	...presetOptions(
		RELIABILITY_PRESETS,
		params.minimumReliabilityPercent,
		(value) => `${value}% or more`
	),
]);
</script>

{#snippet dollarPrefix()}
	<ChipInputPrefix>$</ChipInputPrefix>
{/snippet}

{#snippet hourSuffix()}
	<ChipInputSuffix>/h</ChipInputSuffix>
{/snippet}

<ListingFilterSection title="Category">
	<ChipDropdown
		fullWidth
		align="start"
		aria-label="Category"
		options={CATEGORY_OPTIONS}
		value={params.category ?? ANY}
		onChange={(value: string) => browser.changeSegment(value)}
	/>
</ListingFilterSection>

<ListingFilterSection title="Resources">
	<div class="grid grid-cols-2 gap-3">
		<ResourceFilterField label="Min vCPU">
			<ChipDropdown
				fullWidth
				align="start"
				aria-label="Min vCPU"
				options={vcpuOptions}
				value={params.cpu}
				onChange={(cpu: string) => browser.update({ cpu })}
			/>
		</ResourceFilterField>
		<ResourceFilterField label="CPU type">
			<ChipDropdown
				fullWidth
				align="start"
				aria-label="CPU type"
				options={CPU_CLASS_OPTIONS}
				value={params.cpuClass}
				onChange={(cpuClass: string) => {
					if (isCpuClass(cpuClass)) browser.update({ cpuClass });
				}}
			/>
		</ResourceFilterField>
		<ResourceFilterField label="Min memory">
			<ChipDropdown
				fullWidth
				align="start"
				aria-label="Min memory"
				options={memoryOptions}
				value={params.memoryGiB}
				onChange={(memoryGiB: string) => browser.update({ memoryGiB })}
			/>
		</ResourceFilterField>
		<ResourceFilterField label="Min disk">
			<ChipDropdown
				fullWidth
				align="start"
				aria-label="Min disk"
				options={diskOptions}
				value={params.diskGiB}
				onChange={(diskGiB: string) => browser.update({ diskGiB })}
			/>
		</ResourceFilterField>
		<ResourceFilterField label="Min GPUs">
			<ChipDropdown
				fullWidth
				align="start"
				aria-label="Min GPUs"
				options={gpuOptions}
				value={params.gpu}
				onChange={(gpu: string) =>
					browser.update(gpu === NO_GPU ? WITHOUT_GPU : { gpu })}
			/>
		</ResourceFilterField>
	</div>
</ListingFilterSection>

<ListingFilterSection title="GPU">
	<ResourceFilterField label="Model">
		<ChipCombobox
			multiple
			fullWidth
			aria-label="GPU model"
			placeholder="Any GPU model"
			options={GPU_MODEL_OPTIONS}
			value={params.gpuType}
			onChange={(gpuType) => {
				browser.update(
					gpuType.length > 0 && params.gpu === NO_GPU
						? { gpuType, gpu: FIRST_GPU }
						: { gpuType }
				);
			}}
		/>
	</ResourceFilterField>
	<ResourceFilterField label="Min VRAM per GPU">
		<ChipDropdown
			fullWidth
			align="start"
			aria-label="Min VRAM per GPU"
			options={vramOptions}
			value={params.minimumGpuMemoryGiB || ANY}
			onChange={(value: string) => {
				const minimumGpuMemoryGiB = value === ANY ? undefined : value;
				browser.update(
					minimumGpuMemoryGiB && params.gpu === NO_GPU
						? { minimumGpuMemoryGiB, gpu: FIRST_GPU }
						: { minimumGpuMemoryGiB }
				);
			}}
		/>
	</ResourceFilterField>
	<ResourceFilterField label="Connection">
		<ChipDropdown
			fullWidth
			align="start"
			aria-label="GPU connection"
			options={GPU_CONNECTION_OPTIONS}
			value={params.gpuConnection ?? ANY}
			onChange={(value: string) => {
				const gpuConnection = findGpuConnection(value);
				browser.update(
					gpuConnection && params.gpu === NO_GPU
						? { gpuConnection, gpu: FIRST_GPU }
						: { gpuConnection }
				);
			}}
		/>
	</ResourceFilterField>
</ListingFilterSection>

<ListingFilterSection title="Rental type">
	<ChipDropdown
		fullWidth
		align="start"
		aria-label="Rental type"
		options={RENTAL_TYPE_FILTER_OPTIONS}
		value={params.rentalType ?? ANY}
		onChange={(value: string) =>
			browser.update({ rentalType: isRentalType(value) ? value : null })}
	/>
</ListingFilterSection>

<ListingFilterSection title="Location">
	<ChipCombobox
		multiple
		fullWidth
		aria-label="Location"
		placeholder="All locations"
		options={browser.locationOptions}
		value={params.locations}
		onChange={(locations) => browser.update({ locations })}
	/>
	<GeolocationAttribution class="px-2" />
</ListingFilterSection>

<ListingFilterSection title="Tier">
	<ChipDropdown
		fullWidth
		align="start"
		aria-label="Minimum tier"
		options={TIER_OPTIONS}
		value={params.minimumTier ?? ANY}
		onChange={(value: string) =>
			browser.update({ minimumTier: isMachineTier(value) ? value : null })}
	/>
</ListingFilterSection>

<ListingFilterSection title="Price">
	<ResourceFilterField label="Max price">
		<ChipInput
			aria-label="Max price per hour in USD"
			inputmode="decimal"
			placeholder="Any"
			bind:value={browser.maxHourlyPrice.value}
			startAdornment={dollarPrefix}
			endAdornment={hourSuffix}
		/>
	</ResourceFilterField>
</ListingFilterSection>

<ListingFilterSection title="Reliability">
	<ChipDropdown
		fullWidth
		align="start"
		aria-label="Minimum reliability"
		options={reliabilityOptions}
		value={params.minimumReliabilityPercent || ANY}
		onChange={(value: string) =>
			browser.update({
				minimumReliabilityPercent: value === ANY ? '' : value,
			})}
	/>
</ListingFilterSection>

<ListingFilterSection title="Availability">
	<ResourceFilterToggle
		label="Show unavailable machines"
		checked={params.includeUnavailable}
		onCheckedChange={(includeUnavailable) =>
			browser.update({ includeUnavailable })}
	/>
	<ResourceFilterToggle
		label="Supports volumes"
		checked={params.persistentVolumes}
		onCheckedChange={(persistentVolumes) =>
			browser.update({ persistentVolumes })}
	/>
	<ResourceFilterToggle
		label={VIRTUAL_MACHINES_ONLY_LABEL}
		checked={params.virtualMachinesOnly}
		onCheckedChange={(virtualMachinesOnly) =>
			browser.update({ virtualMachinesOnly })}
	/>
</ListingFilterSection>
