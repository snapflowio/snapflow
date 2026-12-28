<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Service } from '@snapflow/api-client';
import type { ModalResult } from '#lib/components/ui/modal/modal-entry.svelte.ts';

interface DeleteServicesModalProps extends ModalResult<readonly string[]> {
	services: readonly Service[];
}
</script>

<script lang="ts">
import { createMutation } from '@tanstack/svelte-query';
import { tick } from 'svelte';
import { toastSettled } from '#lib/api/errors/show-api-error.ts';
import { deleteServicesMutationOptions } from '#lib/api/services/services.ts';
import Badge from '#lib/components/ui/badge.svelte';
import LabeledCheckbox from '#lib/components/ui/checkbox/labeled-checkbox.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter, {
	ModalFooterFocus,
} from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { serviceKindLabel } from '#lib/features/services/lib/service-kind.ts';
import { pluralize } from '#lib/utils/text.ts';

let { services }: DeleteServicesModalProps = $props();

const modal = useModal<readonly string[]>();
let deleteVolumes = $state(false);
let deleteBackupFiles = $state(false);
const remove = createMutation(() => deleteServicesMutationOptions());
const title = $derived(
	services.length === 1 ? 'Delete service' : 'Delete services'
);

async function submit(): Promise<void> {
	const settled = await modal.run(
		() => remove.mutateAsync({ services, deleteVolumes, deleteBackupFiles }),
		null
	);
	if (!settled) return;
	modal.settle(settled.failed.map(({ item }) => item.id));
	void tick().then(() =>
		toastSettled(
			settled,
			`${pluralize(settled.succeeded.length, 'service')} deleted`
		)
	);
}
</script>

<ModalHeader>{title}</ModalHeader>
<ModalBody class="gap-4">
	<p class="wrap-break-word text-(--text-muted) text-sm">
		Are you sure you want to delete
		<strong class="font-medium">{pluralize(services.length, 'service')}</strong
		>?
		<span class="text-(--text-error)">This action cannot be undone.</span>
	</p>
	<ul class="flex max-h-40 flex-col gap-2 overflow-y-auto">
		{#each services as service (service.id)}
			<li class="flex items-center gap-2 text-sm">
				<Badge size="sm">{serviceKindLabel(service.kind)}</Badge>
				<span class="truncate">{service.name}</span>
			</li>
		{/each}
	</ul>
	<LabeledCheckbox
		bind:checked={deleteVolumes}
		description="Otherwise they stay on the Volumes page and stay billed."
	>
		Delete their volumes
	</LabeledCheckbox>
	<LabeledCheckbox
		bind:checked={deleteBackupFiles}
		description="Otherwise they stay in your bucket and can be restored."
	>
		Delete their backup files
	</LabeledCheckbox>
</ModalBody>
<ModalFooter focus={ModalFooterFocus.Cancel}>
	{#snippet primary()}
		<Chip
			variant="destructive"
			loading={modal.pending}
			onclick={() => void submit()}
		>
			{title}
		</Chip>
	{/snippet}
</ModalFooter>
