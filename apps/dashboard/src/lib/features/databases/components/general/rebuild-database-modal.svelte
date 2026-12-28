<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Database, Deployment } from '@snapflow/api-client';
import type { ModalResult } from '#lib/components/ui/modal/modal-entry.svelte.ts';

interface RebuildDatabaseModalProps extends ModalResult<Deployment> {
	database: Database;
}
</script>

<script lang="ts">
import { createMutation } from '@tanstack/svelte-query';
import { rebuildDatabaseMutationOptions } from '#lib/api/databases.ts';
import LabeledCheckbox from '#lib/components/ui/checkbox/labeled-checkbox.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter, {
	ModalFooterFocus,
} from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';

let { database }: RebuildDatabaseModalProps = $props();

const modal = useModal<Deployment>();
const nameInputId = $props.id();
let deleteVolume = $state(false);
let typedName = $state('');
const ready = $derived(typedName.trim() === database.appName);
const rebuild = createMutation(() =>
	rebuildDatabaseMutationOptions(database.id)
);

async function submit(): Promise<void> {
	if (!ready) return;
	const deployment = await modal.run(
		() => rebuild.mutateAsync({ appName: database.appName, deleteVolume }),
		null
	);
	if (deployment) modal.settle(deployment);
}
</script>

<ModalHeader>Rebuild database</ModalHeader>
<ModalBody class="gap-4">
	<p class="wrap-break-word text-(--text-muted) text-sm">
		<strong class="font-medium">{database.name}</strong>
		restarts with an empty data volume. Name, credentials and settings stay.
		<span class="text-(--text-error)"
			>{deleteVolume
				? 'All of its data is deleted for good.'
				: 'It starts without its current data.'}</span
		>
	</p>
	<LabeledCheckbox
		bind:checked={deleteVolume}
		description="Otherwise it stays on the Volumes page and stays billed."
	>
		Delete the old data volume
	</LabeledCheckbox>
	<div class="flex flex-col gap-2">
		<label for={nameInputId} class="text-(--text-muted) text-sm">
			Type
			<span class="font-mono text-(--text-primary)">{database.appName}</span>
			to confirm
		</label>
		<ChipInput
			id={nameInputId}
			bind:value={typedName}
			autocomplete="off"
			spellcheck={false}
		/>
	</div>
</ModalBody>
<ModalFooter focus={ModalFooterFocus.Cancel}>
	{#snippet primary()}
		<Chip
			variant="destructive"
			loading={modal.pending}
			disabledReason={ready ? null : `Type ${database.appName} to confirm`}
			onclick={() => void submit()}
		>
			Rebuild database
		</Chip>
	{/snippet}
</ModalFooter>
