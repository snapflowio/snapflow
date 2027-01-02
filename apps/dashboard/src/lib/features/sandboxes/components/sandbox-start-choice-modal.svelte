<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { WhenMachineUnavailable } from '@snapflow/api-client';
import type { PlacementError } from '#lib/features/sandboxes/lib/placement-errors.ts';

interface SandboxStartChoiceModalProps {
	failure: PlacementError;
	onChoose: (choice: WhenMachineUnavailable) => Promise<unknown>;
}

const START_FAILURE = 'Failed to start the sandbox';
</script>

<script lang="ts">
import { WhenMachineUnavailable as Choice } from '@snapflow/api-client';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { placementErrorAttention } from '#lib/features/sandboxes/lib/sandbox-attention.ts';
import SandboxAttentionNotice from './sandbox-attention-notice.svelte';

let { failure, onChoose }: SandboxStartChoiceModalProps = $props();

const modal = useModal();
let chosen = $state<WhenMachineUnavailable | null>(null);

async function choose(choice: WhenMachineUnavailable): Promise<void> {
	chosen = choice;
	let started = false;
	await modal.run(async () => {
		await onChoose(choice);
		started = true;
	}, START_FAILURE);
	if (started) modal.settle();
}
</script>

<ModalHeader>Pinned machine unavailable</ModalHeader>
<ModalBody>
	<SandboxAttentionNotice attention={placementErrorAttention(failure)} />
	<p class="text-(--text-muted) text-sm">
		Wait for this machine, or move the sandbox. Moving restores its backup on
		the best matching machine nearby, at that machine’s current price.
	</p>
</ModalBody>
<ModalFooter>
	{#snippet secondary()}
		<Chip
			variant="secondary"
			loading={modal.pending && chosen === Choice.Wait}
			disabled={modal.pending}
			onclick={() => void choose(Choice.Wait)}
		>
			Wait
		</Chip>
	{/snippet}
	{#snippet primary()}
		<Chip
			variant="primary"
			loading={modal.pending && chosen === Choice.Move}
			disabled={modal.pending}
			onclick={() => void choose(Choice.Move)}
		>
			Move and start
		</Chip>
	{/snippet}
</ModalFooter>
