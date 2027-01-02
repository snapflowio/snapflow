<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { useFieldContext } from '#lib/components/form/form-context.ts';
import SelectField from '#lib/components/form/select-field.svelte';
import { CONTAINER_ISOLATION_INFO } from '#lib/features/listings/lib/listing-format.ts';
import { PlacementMachines } from '#lib/features/machines/state/placement-machines.svelte.ts';

let { hint }: { hint?: string } = $props();

const field = useFieldContext<string>();
const machines = new PlacementMachines(() => field.state.value);
</script>

{#snippet isolationHint()}
	<span class="flex flex-col gap-1">
		{#if hint}
			<span>{hint}</span>
		{/if}
		<span>{CONTAINER_ISOLATION_INFO}</span>
	</span>
{/snippet}

<SelectField
	label="Machine"
	options={machines.options}
	placeholder={machines.placeholder}
	searchable
	hint={machines.isolatesWithContainers ? isolationHint : hint}
/>
