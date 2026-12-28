<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { MachineCategory, PlacementKind } from '@snapflow/api-client';
import { MACHINE_CATEGORY_LABELS } from '#lib/features/listings/lib/listing-format.ts';
import type { SandboxCreation } from '#lib/features/sandboxes/state/sandbox-creation.svelte.ts';

const INTERRUPTIBLE_DESCRIPTION =
	'Lower price on idle capacity. Stopped and archived when an on-demand sandbox needs the machine.';
const ANY_CATEGORY = '';
const ANY_CATEGORY_LABEL = 'Any category';
const CATEGORY_OPTIONS = [
	{ label: ANY_CATEGORY_LABEL, value: ANY_CATEGORY },
	...Object.values(MachineCategory).map((category) => ({
		label: MACHINE_CATEGORY_LABELS[category],
		value: category,
	})),
];
</script>

<script lang="ts">
import MachineField from '#lib/features/workloads/components/placement/machine-field.svelte';
import MaxPriceField from '#lib/features/workloads/components/placement/max-price-field.svelte';
import PlacementPreferenceFields from '#lib/features/workloads/components/placement/placement-preference-fields.svelte';

let { creation }: { creation: SandboxCreation } = $props();

const form = $derived(creation.form);
</script>

{#if creation.values.placementKind === PlacementKind.Pinned}
	<form.AppField name="machineId">
		{#snippet children()}
			<MachineField hint="The sandbox always runs on this machine." />
		{/snippet}
	</form.AppField>
	{#if creation.values.wholeMachine}
		<form.AppField name="maxHourlyPriceUsd">
			{#snippet children()}
				<MaxPriceField
					hint="A price increase above this stops the sandbox; its disk is kept."
				/>
			{/snippet}
		</form.AppField>
	{:else if !creation.usesGpu}
		<form.AppField name="interruptible">
			{#snippet children(field)}
				<field.SwitchField
					label="Interruptible"
					description={INTERRUPTIBLE_DESCRIPTION}
				/>
			{/snippet}
		</form.AppField>
	{/if}
{:else}
	<PlacementPreferenceFields
		interruptibleDescription={creation.usesGpu
			? undefined
			: INTERRUPTIBLE_DESCRIPTION}
	>
		{#snippet field(name, control)}
			<form.AppField {name}>
				{#snippet children()}
					{@render control()}
				{/snippet}
			</form.AppField>
		{/snippet}
	</PlacementPreferenceFields>
	<form.AppField name="placementCategory">
		{#snippet children(field)}
			<field.SelectField
				label="Category"
				options={CATEGORY_OPTIONS}
				placeholder={ANY_CATEGORY_LABEL}
			/>
		{/snippet}
	</form.AppField>
{/if}
