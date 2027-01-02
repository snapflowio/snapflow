<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
interface FileDropFieldProps {
	label: string;
	accept: string;
	prompt: string;
	hint: string;
	disabled?: boolean;
}
</script>

<script lang="ts">
import { formatBytes } from '@snapflow/schemas/common/utils/format-bytes.util';
import { announcer } from '#lib/components/ui/announcer/announcer.svelte.ts';
import IconTile from '#lib/components/ui/avatar/icon-tile.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import Upload from '~icons/keyline-icons/upload-two-tone';
import FieldFrame from './field-frame.svelte';
import { useFieldContext } from './form-context.ts';

let {
	label,
	accept,
	prompt,
	hint,
	disabled = false,
}: FileDropFieldProps = $props();

const field = useFieldContext<File | null>();
const inputId = $props.id();
let input = $state<HTMLInputElement | null>(null);
let dragging = $state(false);

function choose(file: File | null | undefined): void {
	if (!file || disabled) return;
	field.handleChange(file);
	announcer.announce(`Chosen file: ${file.name}`);
}
</script>

<FieldFrame
	id={inputId}
	{label}
	{hint}
	errors={field.state.meta.errors}
	layout="stacked"
>
	{#snippet control({ invalid, describedBy })}
		<fieldset
			aria-label={label}
			class={[
				'flex min-w-0 flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-8 text-center transition-colors duration-(--motion-quick)',
				dragging
					? 'border-(--accent) bg-(--accent-surface)'
					: 'border-(--field-line-hover) bg-(--field) hover-hover:border-(--text-subtle)',
			]}
			ondragover={(event) => {
				event.preventDefault();
				dragging = !disabled;
			}}
			ondragleave={() => {
				dragging = false;
			}}
			ondrop={(event) => {
				event.preventDefault();
				dragging = false;
				choose(event.dataTransfer?.files.item(0));
			}}
		>
			<IconTile icon={Upload} size="sm" />
			<p class="max-w-full truncate font-medium text-(--text-primary) text-sm">
				{field.state.value
					? `${field.state.value.name} (${formatBytes(field.state.value.size)})`
					: prompt}
			</p>
			<Chip
				variant="secondary"
				size="compact"
				{disabled}
				aria-describedby={describedBy}
				aria-invalid={invalid || undefined}
				onclick={() => input?.click()}
			>
				{field.state.value ? 'Choose another file' : 'Choose file'}
			</Chip>
			<input
				bind:this={input}
				id={inputId}
				type="file"
				{accept}
				{disabled}
				class="sr-only"
				tabindex={-1}
				aria-describedby={describedBy}
				onchange={({ currentTarget }) => {
					choose(currentTarget.files?.item(0));
					currentTarget.value = '';
				}}
			>
		</fieldset>
	{/snippet}
</FieldFrame>
