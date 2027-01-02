<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { TileVisual } from '#lib/components/ui/avatar/icon-tile.svelte';

interface ServiceIconFieldProps {
	fallback: TileVisual;
	disabled: boolean;
}
</script>

<script lang="ts">
import { useFieldContext } from '#lib/components/form/form-context.ts';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import IconTile from '#lib/components/ui/avatar/icon-tile.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { recoverFocus } from '#lib/features/services/lib/recover-focus.ts';
import {
	SERVICE_ICON_ACCEPT,
	SERVICE_ICON_HINT,
	serviceIconFromFile,
} from '#lib/features/services/lib/service-icon-image.ts';
import Upload from '~icons/keyline-icons/upload-two-tone';

let { fallback, disabled }: ServiceIconFieldProps = $props();

const field = useFieldContext<string | null>();
const id = $props.id();
const descriptionId = `${id}-description`;
const errorId = `${id}-error`;
let input = $state<HTMLInputElement | null>(null);
let uploadButton = $state<HTMLButtonElement | HTMLAnchorElement | null>(null);
let failure = $state<string | null>(null);
let dragging = $state(false);

async function choose(file: File | undefined): Promise<void> {
	if (!file || disabled) return;
	const result = await serviceIconFromFile(file);
	if ('error' in result) {
		failure = result.error;
		return;
	}
	failure = null;
	field.handleChange(result.icon);
}

function drop(event: DragEvent): void {
	event.preventDefault();
	dragging = false;
	void choose(event.dataTransfer?.files[0]);
}
</script>

<SettingsRow
	label="Icon"
	description={SERVICE_ICON_HINT}
	{descriptionId}
	{errorId}
	error={failure}
>
	<fieldset
		aria-label="Icon"
		aria-describedby={failure ? errorId : descriptionId}
		class={[
			'flex min-w-0 flex-wrap items-center gap-3 rounded-xl outline-dashed outline-1 outline-offset-4 transition-colors duration-(--motion-quick)',
			dragging ? 'outline-(--accent-fill)' : 'outline-transparent',
		]}
		ondragover={(event) => {
			event.preventDefault();
			dragging = !disabled;
		}}
		ondragleave={() => {
			dragging = false;
		}}
		ondrop={drop}
	>
		<IconTile
			{...fallback}
			image={field.state.value}
			class="size-12 rounded-xl"
		/>
		{#if !disabled}
			<Chip
				bind:ref={uploadButton}
				variant="secondary"
				size="compact"
				leftIcon={Upload}
				onclick={() => input?.click()}
			>
				{field.state.value ? 'Change icon' : 'Upload icon'}
			</Chip>
			{#if field.state.value}
				<Chip
					aria-label="Remove icon"
					variant="ghost"
					size="compact"
					onclick={() => {
						failure = null;
						field.handleChange(null);
						void recoverFocus(() => uploadButton);
					}}
				>
					Remove
				</Chip>
			{/if}
		{/if}
		<input
			bind:this={input}
			type="file"
			accept={SERVICE_ICON_ACCEPT}
			class="sr-only"
			tabindex="-1"
			aria-hidden="true"
			onchange={(event) => {
				const file = event.currentTarget.files?.[0];
				event.currentTarget.value = '';
				void choose(file);
			}}
		>
	</fieldset>
</SettingsRow>
