<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Location } from '@snapflow/api-client';
import type { ChipOption } from '#lib/components/ui/chip/chip-selection.ts';
import type { TemplateDeployForm } from '#lib/features/templates/state/template-deploy.svelte.ts';

interface TemplatePlacementFieldsProps {
	form: TemplateDeployForm;
	locationOptions: readonly ChipOption[];
	callerLocation: Location | null;
	disabled: boolean;
}
</script>

<script lang="ts">
import GeolocationAttribution from '#lib/features/locations/components/geolocation-attribution.svelte';
import { formatLocation } from '#lib/features/locations/lib/location-format.ts';

let {
	form,
	locationOptions,
	callerLocation,
	disabled,
}: TemplatePlacementFieldsProps = $props();

const automaticLabel = $derived.by(() => {
	const caller = formatLocation(callerLocation);
	return caller ? `Nearest to you (${caller})` : 'Nearest available machine';
});
</script>

{#snippet locationHint()}
	<span class="flex flex-wrap items-center justify-between gap-x-3">
		<span>Restrict to continents or countries, most preferred first.</span>
		<GeolocationAttribution />
	</span>
{/snippet}

<form.AppField name="locations">
	{#snippet children(field)}
		<field.MultiSelectField
			label="Location"
			options={locationOptions}
			emptyLabel={automaticLabel}
			disabled={disabled || locationOptions.length === 0}
			searchable
			hint={locationHint}
		/>
	{/snippet}
</form.AppField>
<form.AppField name="ownMachinesOnly">
	{#snippet children(field)}
		<field.SwitchField
			label="Only my machines"
			description="Machine time on your own machines is free and does not count against quotas."
			{disabled}
		/>
	{/snippet}
</form.AppField>
