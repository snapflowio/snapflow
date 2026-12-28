<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { HTMLTextareaAttributes } from 'svelte/elements';
import type { FieldContent } from './field-content.svelte';

type NativeTextareaProps = Omit<
	HTMLTextareaAttributes,
	'children' | 'name' | 'onblur' | 'onchange' | 'oninput' | 'value'
>;

interface TextareaFieldProps extends NativeTextareaProps {
	hint?: string;
	label: FieldContent;
	monospace?: boolean;
}
</script>

<script lang="ts">
import ChipTextarea from '#lib/components/ui/chip/chip-textarea.svelte';
import FieldFrame from './field-frame.svelte';
import { useFieldContext } from './form-context.ts';

let {
	class: className,
	hint,
	id,
	label,
	monospace = false,
	...textareaProps
}: TextareaFieldProps = $props();

const field = useFieldContext<string>();
const fallbackId = $props.id();
const textareaId = $derived(id ?? fallbackId);
</script>

<FieldFrame
	id={textareaId}
	{label}
	{hint}
	errors={field.state.meta.errors}
	layout="stacked"
>
	{#snippet control({ invalid, describedBy })}
		<ChipTextarea
			error={invalid}
			{...textareaProps}
			bind:value={() => field.state.value, field.handleChange}
			id={textareaId}
			name={field.name}
			onblur={field.handleBlur}
			aria-invalid={invalid || undefined}
			aria-describedby={describedBy ?? textareaProps['aria-describedby']}
			class={[monospace && 'font-mono', className]}
		/>
	{/snippet}
</FieldFrame>
