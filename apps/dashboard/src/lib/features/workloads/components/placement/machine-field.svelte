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
import { PlacementMachines } from '#lib/features/machines/state/placement-machines.svelte.ts';

let { hint }: { hint?: string } = $props();

const field = useFieldContext<string>();
const machines = new PlacementMachines(() => field.state.value);
</script>

<SelectField
	label="Machine"
	options={machines.options}
	placeholder={machines.placeholder}
	searchable
	{hint}
/>
