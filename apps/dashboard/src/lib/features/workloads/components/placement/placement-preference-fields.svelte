<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Snippet } from 'svelte';
import type { PlacementPreferenceField } from '#lib/features/workloads/lib/placement-form.ts';

interface PlacementPreferenceFieldsProps {
	interruptibleDescription?: string;
	field: Snippet<[PlacementPreferenceField, Snippet]>;
}

const NEAREST_LABEL = 'Nearest available machine';
const CONTAINER_ISOLATION_DESCRIPTION =
	'Also use machines without hardware virtualization. Your work then runs in gVisor containers next to the work of other customers, not in its own virtual machine, which is weaker isolation.';
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { machineLocationsQueryOptions } from '#lib/api/locations.ts';
import MultiSelectField from '#lib/components/form/multi-select-field.svelte';
import SelectField from '#lib/components/form/select-field.svelte';
import SwitchField from '#lib/components/form/switch-field.svelte';
import GeolocationAttribution from '#lib/features/locations/components/geolocation-attribution.svelte';
import {
	formatLocation,
	locationOptions,
} from '#lib/features/locations/lib/location-format.ts';
import {
	ANY_TIER_LABEL,
	TIER_OPTIONS,
} from '#lib/features/workloads/lib/placement-form.ts';
import MaxPriceField from './max-price-field.svelte';

let { interruptibleDescription, field }: PlacementPreferenceFieldsProps =
	$props();

const locationsQuery = createQuery(() => machineLocationsQueryOptions());
const locations = $derived(
	locationOptions(locationsQuery.data?.continents ?? [])
);
const nearestLabel = $derived.by(() => {
	const caller = formatLocation(locationsQuery.data?.caller);
	return caller ? `Nearest to you (${caller})` : NEAREST_LABEL;
});
</script>

{#snippet locationHint()}
	<span class="flex flex-wrap items-center justify-between gap-x-3">
		<span>Restrict to continents or countries, most preferred first.</span>
		<GeolocationAttribution />
	</span>
{/snippet}

{#snippet location()}
	<MultiSelectField
		label="Location"
		options={locations}
		emptyLabel={nearestLabel}
		disabled={locations.length === 0}
		searchable
		hint={locationHint}
	/>
{/snippet}

{#snippet tier()}
	<SelectField
		label="Minimum tier"
		options={TIER_OPTIONS}
		placeholder={ANY_TIER_LABEL}
	/>
{/snippet}

{#snippet maxPrice()}
	<MaxPriceField />
{/snippet}

{#snippet interruptible()}
	<SwitchField label="Interruptible" description={interruptibleDescription} />
{/snippet}

{#snippet containerIsolation()}
	<SwitchField
		label="Allow container isolation"
		description={CONTAINER_ISOLATION_DESCRIPTION}
	/>
{/snippet}

{@render field('locations', location)}
{@render field('minimumTier', tier)}
{@render field('maxHourlyPriceUsd', maxPrice)}
{#if interruptibleDescription}
	{@render field('interruptible', interruptible)}
{/if}
{@render field('allowContainerIsolation', containerIsolation)}
