<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
interface DeleteBackupModalProps {
	name: string;
	remove: (deleteFiles: boolean) => Promise<unknown>;
}
</script>

<script lang="ts">
import LabeledCheckbox from '#lib/components/ui/checkbox/labeled-checkbox.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter, {
	ModalFooterFocus,
} from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';

let { name, remove }: DeleteBackupModalProps = $props();

const modal = useModal();
let deleteFiles = $state(false);

async function submit(): Promise<void> {
	let removed = false;
	await modal.run(async () => {
		await remove(deleteFiles);
		removed = true;
	}, null);
	if (removed) modal.settle();
}
</script>

<ModalHeader>Delete backup</ModalHeader>
<ModalBody class="gap-4">
	<p class="wrap-break-word text-(--text-muted) text-sm">
		Are you sure you want to delete
		<strong class="font-medium">{name}</strong>?
		<span class="text-(--text-error)"
			>No new files are created after that.</span
		>
	</p>
	<LabeledCheckbox
		bind:checked={deleteFiles}
		description="Without this, the files stay in your bucket and can still be restored."
	>
		Delete its files from the destination
	</LabeledCheckbox>
</ModalBody>
<ModalFooter focus={ModalFooterFocus.Cancel}>
	{#snippet primary()}
		<Chip
			variant="destructive"
			loading={modal.pending}
			onclick={() => void submit()}
		>
			Delete backup
		</Chip>
	{/snippet}
</ModalFooter>
