<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Destination } from '@snapflow/api-client';

interface DeleteDestinationModalProps {
	destination: Destination;
}

const ACKNOWLEDGE_LABEL = "I understand this can't be undone";
const DELETE_FAILED = 'Failed to delete the destination';
</script>

<script lang="ts">
import { ApiErrorCode } from '@snapflow/api-client';
import { createMutation } from '@tanstack/svelte-query';
import { quietMutation } from '#lib/api/client/mutation-meta.ts';
import { deleteDestinationMutationOptions } from '#lib/api/destinations.ts';
import { hasErrorCode } from '#lib/api/errors/api-error-details.ts';
import LabeledCheckbox from '#lib/components/ui/checkbox/labeled-checkbox.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter, {
	ModalFooterFocus,
} from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { toast } from '#lib/components/ui/toast/toasts.svelte.ts';

let { destination }: DeleteDestinationModalProps = $props();

const modal = useModal();
const removal = createMutation(() =>
	quietMutation(deleteDestinationMutationOptions())
);
let acknowledged = $state(false);
let abandonFileDeletion = $state(false);
let filesPending = $state(false);

async function remove(): Promise<void> {
	if (!acknowledged) return;
	let removed = false;
	await modal.run(async () => {
		try {
			await removal.mutateAsync({ destination, abandonFileDeletion });
			removed = true;
		} catch (error) {
			if (hasErrorCode(error, ApiErrorCode.DestinationFileDeletionPending)) {
				filesPending = true;
			}
			throw error;
		}
	}, DELETE_FAILED);
	if (!removed) return;
	modal.settle();
	toast.success(`Deleted ${destination.name}`);
}
</script>

<ModalHeader>Delete destination</ModalHeader>
<ModalBody class="gap-4">
	<p class="wrap-break-word text-(--text-muted) text-sm">
		Are you sure you want to delete
		<strong class="font-medium">{destination.name}</strong>? The files in the
		bucket stay.
		{#if destination.encryptionRecipient}
			<span class="text-(--text-error)"
				>Its encryption key is deleted too. Without a copy of that key, the
				encrypted backups can never be opened again.</span
			>
		{/if}
	</p>
	{#if filesPending}
		<LabeledCheckbox
			bind:checked={abandonFileDeletion}
			description="Files of deleted backups that are still waiting for removal then stay in the bucket, where you keep paying for them. Delete them there yourself."
		>
			Stop removing files and delete the destination anyway
		</LabeledCheckbox>
	{/if}
	<LabeledCheckbox bind:checked={acknowledged}>
		{ACKNOWLEDGE_LABEL}
	</LabeledCheckbox>
</ModalBody>
<ModalFooter focus={ModalFooterFocus.Cancel}>
	{#snippet primary()}
		<Chip
			variant="destructive"
			loading={modal.pending}
			disabled={!acknowledged}
			onclick={() => void remove()}
		>
			Delete destination
		</Chip>
	{/snippet}
</ModalFooter>
