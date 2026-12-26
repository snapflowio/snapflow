<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import FieldFrame from '#lib/components/form/field-frame.svelte';
import { useFieldContext } from '#lib/components/form/form-context.ts';
import ChipDropdown from '#lib/components/ui/chip/chip-dropdown.svelte';
import {
	isInterruptible,
	RENTAL_TYPE_HINTS,
	RENTAL_TYPE_OPTIONS,
	rentalType,
} from '#lib/features/workloads/lib/gpu.ts';

const LABEL = 'Rental type';

const field = useFieldContext<boolean>();
const id = $props.id();
const selected = $derived(rentalType(field.state.value));
</script>

<FieldFrame
	{id}
	label={LABEL}
	hint={RENTAL_TYPE_HINTS[selected]}
	errors={field.state.meta.errors}
>
	{#snippet control({ invalid, describedBy })}
		<ChipDropdown
			{id}
			fullWidth
			align="start"
			aria-label={LABEL}
			aria-describedby={describedBy}
			aria-invalid={invalid}
			options={RENTAL_TYPE_OPTIONS}
			value={selected}
			onblur={field.handleBlur}
			onChange={(value: string) => field.handleChange(isInterruptible(value))}
		/>
	{/snippet}
</FieldFrame>
