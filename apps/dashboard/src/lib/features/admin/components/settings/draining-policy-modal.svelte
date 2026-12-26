<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { DrainingMode, type SetDrainingPolicy } from '@snapflow/api-client';

const DRAINING_MODE_OPTIONS = [
	{ label: 'Migrate', value: DrainingMode.Migrate },
	{ label: 'Archive', value: DrainingMode.Archive },
] as const;

const DRAINING_MODE_DESCRIPTIONS: Record<DrainingMode, string> = {
	[DrainingMode.Migrate]:
		'Stopped sandboxes on a draining machine move to other machines.',
	[DrainingMode.Archive]:
		'Stopped sandboxes on a draining machine are archived.',
};

interface DrainingPolicyModalProps {
	current: SetDrainingPolicy;
	onSave: (policy: SetDrainingPolicy) => Promise<unknown>;
}
</script>

<script lang="ts">
import { untrack } from 'svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipSwitch from '#lib/components/ui/chip/chip-switch.svelte';
import Label from '#lib/components/ui/label.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import Switch from '#lib/components/ui/switch.svelte';

let { current, onSave }: DrainingPolicyModalProps = $props();

const modal = useModal();
const forceId = $props.id();
const forceHintId = `${forceId}-hint`;
const initial = untrack(() => current);
let mode = $state(initial.mode);
let force = $state(initial.force);
const changed = $derived(mode !== initial.mode || force !== initial.force);

modal.guard({ dirty: () => changed });

const modeHintId = `${forceId}-mode-hint`;

async function submit(): Promise<void> {
	if (!changed) return;
	const saved = await modal.run(async () => {
		await onSave({ mode, force });
		return true;
	}, null);
	if (saved) modal.settle();
}
</script>

<ModalHeader>Machine draining</ModalHeader>
<ModalBody>
	<ModalField
		label="Mode"
		hint={DRAINING_MODE_DESCRIPTIONS[mode]}
		hintId={modeHintId}
	>
		<ChipSwitch
			aria-label="Draining mode"
			aria-describedby={modeHintId}
			options={DRAINING_MODE_OPTIONS}
			bind:value={mode}
		/>
	</ModalField>
	<div class="flex items-center justify-between gap-4">
		<div class="flex min-w-0 flex-col gap-1">
			<Label for={forceId}>Force</Label>
			<p id={forceHintId} class="text-(--text-muted) text-sm">
				Stop running sandboxes so drains finish instead of waiting for them.
			</p>
		</div>
		<Switch
			id={forceId}
			aria-describedby={forceHintId}
			disabled={modal.pending}
			bind:checked={force}
		/>
	</div>
</ModalBody>
<ModalFooter>
	{#snippet primary()}
		<Chip
			variant="primary"
			loading={modal.pending}
			disabled={!changed}
			onclick={() => void submit()}
		>
			Save
		</Chip>
	{/snippet}
</ModalFooter>
