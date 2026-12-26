<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { scrollRegion } from '#lib/components/detail/scroll-region.ts';
import ResourceStateBadge from '#lib/components/resource/resource-state-badge.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter, {
	ModalFooterFocus,
} from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import Skeleton, {
	SKELETON_SECTION_ROWS,
} from '#lib/components/ui/skeleton/skeleton.svelte';
import { sandboxCountLabel } from '#lib/features/sandboxes/lib/sandbox-list-actions.ts';
import { sandboxStateLabel } from '#lib/features/sandboxes/lib/sandbox-state.ts';
import type { RecursiveSandboxDelete } from '#lib/features/sandboxes/state/recursive-sandbox-delete.svelte.ts';

interface RecursiveDeleteSandboxModalProps {
	deletion: RecursiveSandboxDelete;
}

let { deletion }: RecursiveDeleteSandboxModalProps = $props();

const modal = useModal();
const nameInputId = $props.id();
let typedName = $state('');
const count = $derived(deletion.sandboxes.length);
const ready = $derived(
	typedName.trim() === deletion.rootName && !deletion.loading && count > 0
);

modal.guard({ pending: () => deletion.deleting });

async function submit(event: SubmitEvent): Promise<void> {
	event.preventDefault();
	if (!ready || deletion.deleting) return;
	if (await deletion.deleteTree()) modal.settle();
}
</script>

<ModalHeader>Delete sandbox and forks</ModalHeader>
<form class="contents" onsubmit={(event) => void submit(event)}>
	<ModalBody class="gap-4">
		{#if deletion.loading}
			<Skeleton class="h-7" repeat={SKELETON_SECTION_ROWS} fade />
		{:else}
			<p class="wrap-break-word text-(--text-muted) text-sm">
				Are you sure you want to delete
				<strong class="font-medium">{sandboxCountLabel(count)}</strong>?
				<span class="text-(--text-error)">
					Descendants are destroyed first, then this sandbox.
				</span>
				Accounting and audit evidence is retained.
			</p>
			{#if count > 0}
				<div
					{...scrollRegion('Sandboxes to delete')}
					class="max-h-48 overflow-y-auto rounded-xl border border-border"
				>
					<ul class="flex flex-col">
						{#each deletion.sandboxes as target (target.id)}
							<li
								class="flex h-11 shrink-0 items-center justify-between gap-3 border-border border-b px-4 last:border-b-0"
							>
								<span class="min-w-0 truncate text-(--text-body) text-sm">
									{target.name}
								</span>
								{#if target.state}
									<ResourceStateBadge
										label={sandboxStateLabel(target.state)}
										state={target.state}
									/>
								{/if}
							</li>
						{/each}
					</ul>
				</div>
			{/if}
			<div class="flex flex-col gap-2">
				<label for={nameInputId} class="text-(--text-muted) text-sm">
					Type
					<span class="font-mono text-(--text-primary)"
						>{deletion.rootName}</span
					>
					to confirm
				</label>
				<ChipInput
					id={nameInputId}
					bind:value={typedName}
					autocomplete="off"
					spellcheck={false}
					disabled={deletion.deleting}
				/>
			</div>
		{/if}
	</ModalBody>
	<ModalFooter focus={ModalFooterFocus.Cancel}>
		{#snippet primary()}
			<Chip
				type="submit"
				variant="destructive"
				loading={deletion.deleting}
				disabled={!ready}
			>
				{deletion.deleting ? `${deletion.progress} of ${count}` : 'Delete all'}
			</Chip>
		{/snippet}
	</ModalFooter>
</form>
