<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const LABEL_CLASS = 'text-sm after:absolute after:inset-0 after:content-[""]';
const LABEL_ENABLED_CLASS = 'cursor-pointer text-(--text-primary)';
const LABEL_DISABLED_CLASS = 'cursor-not-allowed text-(--text-muted)';
</script>

<script lang="ts">
import type { Snippet } from 'svelte';
import Checkbox, { type CheckboxState } from './checkbox.svelte';

interface LabeledCheckboxProps {
	checked?: CheckboxState;
	children: Snippet;
	description?: string;
	disabled?: boolean;
	error?: boolean;
	errorId?: string;
	required?: boolean;
	onCheckedChange?: (checked: boolean) => void;
}

let {
	checked = $bindable(false),
	children,
	description,
	disabled,
	error: invalid = false,
	errorId,
	required = false,
	onCheckedChange,
}: LabeledCheckboxProps = $props();

const id = $props.id();
const descriptionIds = $derived(
	[description && `${id}-description`, invalid && errorId]
		.filter(Boolean)
		.join(' ') || undefined
);
</script>

<div class="relative flex items-start gap-2.5">
	<Checkbox
		{id}
		class="z-10 mt-0.5"
		{checked}
		{disabled}
		aria-describedby={descriptionIds}
		aria-invalid={invalid || undefined}
		aria-required={required || undefined}
		onCheckedChange={(next) => {
			checked = next;
			onCheckedChange?.(next);
		}}
	/>
	<div class="flex min-w-0 flex-col gap-0.5">
		<!-- biome-ignore lint/a11y/noLabelWithoutControl: the label text comes from the children snippet, which Biome cannot see; the control is linked through for={id} -->
		<label
			for={id}
			class={[
				LABEL_CLASS,
				disabled ? LABEL_DISABLED_CLASS : LABEL_ENABLED_CLASS,
			]}
		>
			{@render children()}
		</label>
		{#if description}
			<p id={`${id}-description`} class="text-(--text-muted) text-sm">
				{description}
			</p>
		{/if}
	</div>
</div>
